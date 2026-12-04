import {
  AiDraftRequestSchema,
  AiDraftResponseSchema,
  LIMITS,
  yearsBucket,
  type AiDraftRequest,
  type AiDraftResponse,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AiFailure } from '../ai/errors.js';
import { TASK_TIMEOUTS } from '../ai/timeouts.js';
import { foldDiacritics } from '../lib/text.js';
import { draftPrompt } from '../prompts/index.js';
import type { DraftLlmOutput } from '../prompts/draft.prompt.js';
import { EXPERIENCE_LEVEL } from '../prompts/shared/skills-rules.js';
import {
  findUnsupportedCredentials,
  findUnsupportedWorkplaceTypes,
} from '../services/credential-guard.js';
import { collectNumberKeys } from '../services/number-guard.js';
import { setQuotaHeaders } from '../services/quota.js';
import { guardYearsAndNumbers, targetExperience } from '../services/summary-guard.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { cleanSuggestions, filterForUser } from './skills.js';
import { checkChargedResponse } from './respond.js';

const MAX = { titles: 3, summaries: 3, certifications: 4 } as const;

/**
 * Chứng chỉ đã đổi tên hoặc ngừng cấp: không gợi ý (lưới an toàn sau quy tắc trong prompt).
 * Chỉ ghi những trường hợp chắc chắn; thêm vào đây khi smoke/eval phát hiện tên cũ khác.
 */
const RETIRED_CERTIFICATIONS: readonly RegExp[] = [
  /google analytics individual qualification|\bGAIQ\b|google analytics iq\b/i, // thay bằng Google Analytics Certification (GA4) từ 2023
  /facebook blueprint/i, // nay là Meta Blueprint / Meta Certified …
  /\bMCSA\b|\bMCSE\b|\bMCSD\b/, // Microsoft ngừng cấp từ 01/2021
  /\bITIL\s*v?3\b/i, // thay bằng ITIL 4
  /CCNA\s+Routing\s+(?:and|&)\s+Switching/i, // gộp thành CCNA từ 02/2020
];

export const isRetiredCertification = (name: string) =>
  RETIRED_CERTIFICATIONS.some((pattern) => pattern.test(name));

const tidy = (value: string) =>
  value
    .normalize('NFC')
    .replace(/^\s*(?:[-–•*·]+|\d+[.)])\s*/, '')
    .replace(/^["“”']+|["“”']+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function uniqueBy<T>(items: T[], key: (item: T) => string, max: number): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (!k || seen.has(k) || result.length >= max) continue;
    seen.add(k);
    result.push(item);
  }
  return result;
}

/**
 * Làm sạch gợi ý /draft: bỏ trùng, cắt độ dài, chặn số bịa trong mục tiêu, lọc kỹ năng trùng ngành.
 * Số năm kinh nghiệm chỉ là nhóm chọn ở định hướng ("3–5 năm" lưu là 3): số đại diện KHÔNG là số có
 * căn cứ; mục tiêu nêu một số năm cụ thể thì đổi thành đúng khoảng (cụm đầu) hoặc `[X]`.
 */
export function cleanDraft(
  output: DraftLlmOutput,
  input: AiDraftRequest,
): Omit<AiDraftResponse, 'requestId' | 'model' | 'fallbackFrom'> & {
  replacedNumbers: number;
  fixedYears: number;
  droppedItems: number;
} {
  const sources = [
    input.industry,
    input.specialization,
    EXPERIENCE_LEVEL[yearsBucket(input.yearsOfExperience)],
  ];
  const allowed = collectNumberKeys([input.industry, input.specialization]);
  const experience = targetExperience(input.yearsOfExperience);
  let replacedNumbers = 0;
  let fixedYears = 0;
  let droppedItems = 0;

  const titles = uniqueBy(
    output.titles.map(tidy).filter((t) => t.length <= LIMITS.shortText),
    foldDiacritics,
    MAX.titles,
  );
  const summaries = uniqueBy(
    output.summaries
      .map(tidy)
      .filter((s) => s.length > 0 && s.length <= LIMITS.summary)
      // Bỏ phương án tự thêm bằng cấp/trường học ("Cử nhân Marketing…") hay loại nơi làm việc
      // ("các agency", "tập đoàn") người dùng chưa khai
      .filter((s) => {
        const unsupported =
          findUnsupportedCredentials(s, sources).length > 0 ||
          findUnsupportedWorkplaceTypes(s, sources).length > 0;
        if (unsupported) droppedItems++;
        return !unsupported;
      })
      .map((s) => {
        const guarded = guardYearsAndNumbers(s, {
          allowedNumbers: allowed,
          experience,
          language: input.language,
        });
        replacedNumbers += guarded.replacedNumbers;
        fixedYears += guarded.fixedYears;
        return guarded.text;
      }),
    foldDiacritics,
    MAX.summaries,
  );
  const skills = filterForUser(
    cleanSuggestions({ professional: output.professional, tools: output.tools, soft: output.soft }),
    { existingSkills: [], industry: input.industry, specialization: input.specialization },
  );
  const certifications = uniqueBy(
    output.certifications
      .map((c) => ({ name: tidy(c.name), issuer: tidy(c.issuer) }))
      .filter((c) => c.name.length > 0 && c.name.length <= LIMITS.mediumText)
      .filter((c) => {
        const retired = isRetiredCertification(c.name);
        if (retired) droppedItems++;
        return !retired;
      })
      .map((c) => ({ ...c, issuer: c.issuer.slice(0, LIMITS.mediumText) })),
    (c) => foldDiacritics(c.name),
    MAX.certifications,
  );
  return { titles, summaries, skills, certifications, replacedNumbers, fixedYears, droppedItems };
}

/** POST /api/cv-ai/draft: gợi ý chức danh, mục tiêu nghề nghiệp, kỹ năng, chứng chỉ sau "Tiếp tục với AI". */
export function aiDraftHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước aiDraftHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = AiDraftRequestSchema.parse(req.body);
    useModel(res, ai, draftPrompt.tier);

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let result;
    let cleaned;
    try {
      result = await ai.generateStructured({
        tier: draftPrompt.tier,
        thinking: draftPrompt.thinking,
        schema: draftPrompt.schema,
        ...TASK_TIMEOUTS.draft,
        ...draftPrompt.build({ ...input, years: yearsBucket(input.yearsOfExperience) }),
      });
      cleaned = cleanDraft(result.output, input);
      // Mục tiêu nghề nghiệp là phần chính của bước gợi ý: không còn phương án nào thì cho thử lại
      if (cleaned.summaries.length === 0) {
        throw new AiFailure('AI_OUTPUT_INVALID', {
          attempts: result.attempts,
          errorName: cleaned.droppedItems > 0 ? 'UnsupportedCredentials' : 'EmptyDraft',
          model: result.modelId,
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    const { replacedNumbers, fixedYears, droppedItems, ...suggestions } = cleaned;
    if (replacedNumbers > 0 || fixedYears > 0 || droppedItems > 0) {
      deps.logger.info('cv_ai_output_cleaned', {
        requestId,
        feature: 'draft',
        replacedNumbers,
        fixedYears,
        droppedItems,
      });
    }
    const payload = await checkChargedResponse(deps, reservation, AiDraftResponseSchema, {
      requestId,
      ...suggestions,
      model: result.modelId,
      fallbackFrom: result.fallbackFrom,
    });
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
