import {
  LIMITS,
  RewriteBulletsRequestSchema,
  RewriteBulletsResponseSchema,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AiFailure } from '../ai/errors.js';
import { TASK_TIMEOUTS } from '../ai/timeouts.js';
import { foldDiacritics } from '../lib/text.js';
import { rewriteBulletsPrompt } from '../prompts/index.js';
import {
  collectApproximateNumbers,
  collectNumberKeys,
  guardNumbers,
  hasPlaceholder,
  keepApproximations,
} from '../services/number-guard.js';
import { setQuotaHeaders } from '../services/quota.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { checkChargedResponse } from './respond.js';

const MAX_BULLETS = 8;

function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Làm sạch gạch đầu dòng bằng code:
 * - CHẶN SỐ BỊA: mọi con số không có trong input (mô tả, vị trí, tổ chức) bị thay bằng [X%] / [X];
 * - GIỮ TỪ ƯỚC LƯỢNG: input ghi "khoảng 50 triệu" mà kết quả ghi "50 triệu" thì thêm lại "khoảng".
 * `hasPlaceholders` tính từ kết quả cuối cùng, không tin giá trị model tự báo.
 */
export function cleanBullets(
  bullets: readonly string[],
  sources: readonly string[],
  language: 'vi' | 'en' = 'vi',
): {
  bullets: string[];
  hasPlaceholders: boolean;
  replacedNumbers: number;
  restoredApproximations: number;
} {
  const allowed = collectNumberKeys(sources);
  const approximate = collectApproximateNumbers(sources);
  const seen = new Set<string>();
  const result: string[] = [];
  let replacedNumbers = 0;
  let restoredApproximations = 0;
  for (const raw of bullets) {
    const text = raw
      .normalize('NFC')
      .replace(/^\s*(?:[-–•*·●▪]+|\d+[.)])\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/[;,]+$/, '')
      .trim();
    if (!text) continue;
    const guarded = guardNumbers(text, allowed);
    replacedNumbers += guarded.replaced;
    const kept = keepApproximations(guarded.text, approximate, language);
    restoredApproximations += kept.restored;
    const bullet = shorten(kept.text, LIMITS.highlight);
    const key = foldDiacritics(bullet);
    if (seen.has(key) || result.length >= MAX_BULLETS) continue;
    seen.add(key);
    result.push(bullet);
  }
  return {
    bullets: result,
    hasPlaceholders: result.some(hasPlaceholder),
    replacedNumbers,
    restoredApproximations,
  };
}

/** POST /api/cv-ai/rewrite-bullets: viết lại mô tả kinh nghiệm / dự án thành gạch đầu dòng. */
export function rewriteBulletsHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước rewriteBulletsHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = RewriteBulletsRequestSchema.parse(req.body);
    useModel(res, ai, rewriteBulletsPrompt.tier);

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let result;
    let cleaned;
    try {
      result = await ai.generateStructured({
        tier: rewriteBulletsPrompt.tier,
        thinking: rewriteBulletsPrompt.thinking,
        schema: rewriteBulletsPrompt.schema,
        ...TASK_TIMEOUTS['rewrite-bullets'],
        ...rewriteBulletsPrompt.build(input),
      });
      cleaned = cleanBullets(
        result.output.bullets,
        [input.text, input.title, input.organization],
        input.language,
      );
      if (cleaned.bullets.length === 0) {
        throw new AiFailure('AI_OUTPUT_INVALID', {
          attempts: result.attempts,
          errorName: 'EmptyBullets',
          model: result.modelId,
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    if (cleaned.replacedNumbers > 0 || cleaned.restoredApproximations > 0) {
      deps.logger.info('cv_ai_output_cleaned', {
        requestId,
        feature: 'rewrite-bullets',
        replacedNumbers: cleaned.replacedNumbers,
        restoredApproximations: cleaned.restoredApproximations,
      });
    }
    const payload = await checkChargedResponse(deps, reservation, RewriteBulletsResponseSchema, {
      requestId,
      bullets: cleaned.bullets,
      hasPlaceholders: cleaned.hasPlaceholders,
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
