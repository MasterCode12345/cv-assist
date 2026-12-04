import {
  LANGUAGE_LABELS,
  TRANSLATE_MAX_CHARS,
  TRANSLATE_MAX_FIELDS,
  TranslateCvRequestSchema,
  TranslateCvResponseSchema,
  collectTranslatableFields,
  fieldPathToParseSection,
  translatableLength,
  translatableMaxLength,
  type Cv,
  type Language,
  type TranslatableField,
  type TranslateItem,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AiFailure } from '../ai/errors.js';
import { TASK_TIMEOUTS } from '../ai/timeouts.js';
import { AppError } from '../lib/errors.js';
import { translateCvPrompt, type TranslateCvLlmOutput } from '../prompts/index.js';
import { setQuotaHeaders } from '../services/quota.js';
import {
  TRANSLATION_KEPT_REASONS,
  checkTranslation,
  collectProtectedTerms,
  type TranslationKeptReason,
} from '../services/translation-guard.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { checkChargedResponse } from './respond.js';

/*
 * POST /api/cv-ai/translate-cv: dịch toàn bộ CV sang ngôn ngữ đích (Phase 6, xem PLAN.md).
 * Code chọn ô cần dịch (collectTranslatableFields: không gửi họ tên, liên hệ, tên công ty/trường…),
 * model dịch một lần, code kiểm từng ô (translation-guard). Không ghi gì vào CV: người dùng duyệt
 * theo mục rồi giao diện mới áp (applyTranslation). Một lần dịch = 1 lượt; không dịch được ô nào thì
 * hoàn lượt. Không log nội dung CV.
 */

/** Ghép bản dịch của model vào từng ô (theo id = số thứ tự) và kiểm từng ô. */
export function buildTranslateItems(
  fields: readonly TranslatableField[],
  output: TranslateCvLlmOutput,
  terms: readonly string[],
  to: Language,
): { items: TranslateItem[]; kept: Partial<Record<TranslationKeptReason, number>> } {
  const byId = new Map<string, string>();
  for (const item of output.items) {
    const id = item.id.trim();
    if (!byId.has(id)) byId.set(id, item.text);
  }
  const kept: Partial<Record<TranslationKeptReason, number>> = {};
  const items = fields.map((field, index): TranslateItem => {
    const section = fieldPathToParseSection(field.field);
    if (!section) throw new Error(`Ô không thuộc mục nào: ${field.field}`);
    const base = { field: field.field, section, original: field.text };
    const check = checkTranslation(field.text, byId.get(String(index + 1)), {
      terms,
      maxLength: translatableMaxLength(field.field) ?? 0,
      to,
    });
    if (check.status === 'translated') {
      return { ...base, translated: check.text, status: 'translated' };
    }
    if (check.status === 'unchanged')
      return { ...base, translated: field.text, status: 'unchanged' };
    kept[check.reason] = (kept[check.reason] ?? 0) + 1;
    const reason =
      check.reason === 'names' && check.term
        ? `Bản dịch làm đổi "${check.term}" nên giữ bản gốc.`
        : TRANSLATION_KEPT_REASONS[check.reason];
    return { ...base, translated: field.text, status: 'kept', reason };
  });
  return { items, kept };
}

export function translateCvHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước translateCvHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = TranslateCvRequestSchema.parse(req.body);
    // Ảnh không bao giờ gửi cho model (và không có ô ảnh nào được dịch)
    const cv: Cv = { ...input.cv, basics: { ...input.cv.basics, image: '' } };
    const fields = collectTranslatableFields(cv, input.to);
    if (fields.length === 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Không có nội dung nào cần dịch: các ô của CV đã viết bằng ${LANGUAGE_LABELS[input.to]}.`,
      );
    }
    if (fields.length > TRANSLATE_MAX_FIELDS || translatableLength(fields) > TRANSLATE_MAX_CHARS) {
      throw new AppError(
        'INPUT_TOO_LONG',
        `CV quá dài để dịch một lần (tối đa ${TRANSLATE_MAX_CHARS.toLocaleString('vi-VN')} ký tự nội dung). Hãy dịch từng ô bằng nút Cải thiện → Dịch.`,
        { maxChars: TRANSLATE_MAX_CHARS, maxFields: TRANSLATE_MAX_FIELDS },
      );
    }
    useModel(res, ai, translateCvPrompt.tier);
    const terms = collectProtectedTerms(cv, fields);

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let result;
    let built;
    try {
      result = await ai.generateStructured({
        tier: translateCvPrompt.tier,
        thinking: translateCvPrompt.thinking,
        schema: translateCvPrompt.schema,
        ...TASK_TIMEOUTS['translate-cv'],
        ...translateCvPrompt.build({
          items: fields.map((f, i) => ({ id: String(i + 1), text: f.text })),
          to: input.to,
          keep: terms,
        }),
      });
      built = buildTranslateItems(fields, result.output, terms, input.to);
      const keptCount = built.items.filter((i) => i.status === 'kept').length;
      const translatedCount = built.items.filter((i) => i.status === 'translated').length;
      // Không ô nào dịch được mà có ô hỏng: coi như AI trả kết quả không dùng được (hoàn lượt)
      if (translatedCount === 0 && keptCount > 0) {
        throw new AiFailure('AI_OUTPUT_INVALID', {
          attempts: result.attempts,
          errorName: 'NoValidTranslation',
          model: result.modelId,
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    // Kiểm response trước khi hoàn lượt cho trường hợp không ô nào cần dịch (không hoàn hai lần)
    const payload = await checkChargedResponse(deps, reservation, TranslateCvResponseSchema, {
      requestId,
      to: input.to,
      items: built.items,
      model: result.modelId,
      fallbackFrom: result.fallbackFrom,
    });
    const translatedCount = built.items.filter((i) => i.status === 'translated').length;
    if (translatedCount === 0) {
      // Mọi ô đã đúng ngôn ngữ đích (tên riêng, thuật ngữ): không tính lượt
      await deps.quota.release(reservation);
      setQuotaHeaders(res, reservation.limit, reservation.remaining + 1);
    }
    const keptTotal = Object.values(built.kept).reduce((sum, n) => sum + n, 0);
    if (keptTotal > 0) {
      deps.logger.info('cv_ai_output_cleaned', {
        requestId,
        feature: 'translate-cv',
        keptItems: keptTotal,
        keptReasons: Object.entries(built.kept)
          .map(([reason, count]) => `${reason}:${count}`)
          .join(','),
      });
    }
    await recordAiRequest(res, deps, {
      status: 'success',
      usage: result.usage,
      attempts: result.attempts,
      model: result.modelId,
      fallbackFrom: result.fallbackFrom,
    });
    setModelHeaders(res, result.modelId, result.fallbackFrom);
    res.json(payload);
  };
}
