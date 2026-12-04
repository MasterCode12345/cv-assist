import {
  ReviewRequestSchema,
  ReviewResponseSchema,
  cleanText,
  fieldPathToSection,
  getAtPath,
  reviewCv,
  type Cv,
  type ReviewSuggestion,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AiFailure } from '../ai/errors.js';
import { TASK_TIMEOUTS } from '../ai/timeouts.js';
import { foldDiacritics } from '../lib/text.js';
import { renderReviewCv, reviewPrompt, type ReviewLlmOutput } from '../prompts/index.js';
import {
  findUnsupportedCredentials,
  findUnsupportedWorkplaceTypes,
} from '../services/credential-guard.js';
import { collectNumberKeys } from '../services/number-guard.js';
import { setQuotaHeaders } from '../services/quota.js';
import {
  cvYearNumbers,
  formatYears,
  guardYearsAndNumbers,
  summaryExperience,
} from '../services/summary-guard.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { checkChargedResponse } from './respond.js';

const MAX_SUGGESTIONS = 5;
const MAX_MESSAGE = 400;
const MAX_EXAMPLE = 600;

function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Đường dẫn model trả về → đường dẫn hợp lệ của CV đã gửi.
 * Không có trong danh sách thì lùi về phần tử cha (ví dụ "work.0.highlights.9" → "work.0") nhưng
 * không lùi về cả mục ("work"), vì góp ý chung chung như vậy không còn chỉ đúng chỗ.
 * Trường thông tin cá nhân không bao giờ có trong danh sách (không gửi cho model) nên bị bỏ.
 */
function resolveField(raw: string, paths: ReadonlySet<string>): string | null {
  const path = raw.trim().replace(/^\[|\]$/g, '');
  if (paths.has(path)) return path;
  const parts = path.split('.');
  for (let length = parts.length - 1; length >= 2; length--) {
    const parent = parts.slice(0, length).join('.');
    if (paths.has(parent)) return parent;
  }
  return null;
}

export interface CleanedSuggestions {
  suggestions: ReviewSuggestion[];
  droppedFields: number;
  replacedNumbers: number;
  droppedExamples: number;
}

/**
 * Kiểm tra góp ý của AI bằng code:
 * - `field` phải là một dòng/phần tử đã gửi cho model (bỏ góp ý trỏ vào trường không có, kể cả
 *   thông tin cá nhân);
 * - CHẶN SỐ BỊA trong câu ví dụ: số không có trong CV thành [X%] / [X];
 * - câu ví dụ tự thêm bằng cấp, trường học hay loại nơi làm việc không có trong CV thì bị bỏ
 *   (giữ lại lời góp ý);
 * - câu ví dụ trùng nguyên văn dòng gốc thì bỏ; góp ý trùng nhau thì giữ một.
 */
export function cleanSuggestions(
  raw: ReviewLlmOutput['suggestions'],
  context: { cv: Cv; paths: ReadonlySet<string>; sources: readonly string[] },
): CleanedSuggestions {
  // Số năm kinh nghiệm: cùng nguồn với /match (số tự ghi → khoảng tự chọn → cộng từ ngày làm việc)
  const experience = summaryExperience(context.cv);
  const allowed = [...context.sources];
  if (experience?.kind === 'years')
    allowed.push(formatYears(experience.years, context.cv.language));
  const allowedNumbers = collectNumberKeys(allowed);
  const supported = cvYearNumbers(context.cv);
  const seen = new Set<string>();
  const suggestions: ReviewSuggestion[] = [];
  let droppedFields = 0;
  let replacedNumbers = 0;
  let droppedExamples = 0;
  for (const item of raw) {
    const field = resolveField(item.field, context.paths);
    const message = shorten(cleanText(item.message), MAX_MESSAGE);
    if (!field) {
      droppedFields += 1;
      continue;
    }
    if (!message) continue;
    let example = shorten(cleanText(item.example, { multiline: true }), MAX_EXAMPLE);
    if (example) {
      // Câu ví dụ cho mục tiêu: cụm số năm đầu tiên là tổng số năm. Câu cho dòng khác: chỉ giữ số
      // năm có căn cứ.
      const guarded = guardYearsAndNumbers(example, {
        allowedNumbers,
        experience,
        language: context.cv.language,
        supported,
        firstIsTotal: field === 'basics.summary',
      });
      replacedNumbers += guarded.replacedNumbers + guarded.fixedYears;
      example = guarded.text;
      const current = getAtPath(context.cv, field);
      if (
        findUnsupportedCredentials(example, context.sources).length > 0 ||
        findUnsupportedWorkplaceTypes(example, context.sources).length > 0
      ) {
        example = '';
        droppedExamples += 1;
      } else if (
        typeof current === 'string' &&
        foldDiacritics(current) === foldDiacritics(example)
      ) {
        example = '';
      }
    }
    const key = `${field}|${foldDiacritics(message)}`;
    if (seen.has(key) || suggestions.length >= MAX_SUGGESTIONS) continue;
    seen.add(key);
    suggestions.push({ field, section: fieldPathToSection(field), message, example });
  }
  return { suggestions, droppedFields, replacedNumbers, droppedExamples };
}

/**
 * POST /api/cv-ai/review: điểm và các mục kiểm tra (bằng code, giống hệt `reviewCv` chạy trên
 * trình duyệt) + 3–5 góp ý của AI. Một lần gọi = một lượt. Model chỉ nhận CV đã bỏ thông tin cá nhân.
 */
export function reviewHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước reviewHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = ReviewRequestSchema.parse(req.body);
    // Ảnh không dùng để chấm và không bao giờ gửi cho model
    const cv: Cv = { ...input.cv, basics: { ...input.cv.basics, image: '' } };
    const review = reviewCv(cv);
    const rendered = renderReviewCv(cv);
    useModel(res, ai, reviewPrompt.tier);

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let result;
    let cleaned;
    try {
      result = await ai.generateStructured({
        tier: reviewPrompt.tier,
        thinking: reviewPrompt.thinking,
        schema: reviewPrompt.schema,
        ...TASK_TIMEOUTS.review,
        ...reviewPrompt.build({
          cvText: rendered.text,
          language: cv.language,
          failedChecks: review.checks.filter((check) => check.applicable && !check.passed),
        }),
      });
      cleaned = cleanSuggestions(result.output.suggestions, {
        cv,
        paths: rendered.paths,
        sources: rendered.sources,
      });
      if (cleaned.suggestions.length === 0) {
        throw new AiFailure('AI_OUTPUT_INVALID', {
          attempts: result.attempts,
          errorName: 'EmptySuggestions',
          model: result.modelId,
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    if (cleaned.droppedFields > 0 || cleaned.replacedNumbers > 0 || cleaned.droppedExamples > 0) {
      deps.logger.info('cv_ai_output_cleaned', {
        requestId,
        feature: 'review',
        droppedItems: cleaned.droppedFields,
        replacedNumbers: cleaned.replacedNumbers,
        droppedExamples: cleaned.droppedExamples,
      });
    }
    const payload = await checkChargedResponse(deps, reservation, ReviewResponseSchema, {
      requestId,
      score: review.score,
      ready: review.ready,
      checks: review.checks,
      suggestions: cleaned.suggestions,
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
