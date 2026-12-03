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
import { collectNumberKeys, guardNumbers } from '../services/number-guard.js';
import { setQuotaHeaders } from '../services/quota.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { cleanSuggestions, filterForUser } from './skills.js';

const MAX = { titles: 3, summaries: 3, certifications: 4 } as const;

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

/** Làm sạch gợi ý /draft: bỏ trùng, cắt độ dài, chặn số bịa trong mục tiêu, lọc kỹ năng trùng ngành. */
export function cleanDraft(
  output: DraftLlmOutput,
  input: AiDraftRequest,
): Omit<AiDraftResponse, 'requestId' | 'model' | 'fallbackFrom'> & { replacedNumbers: number } {
  const allowed = collectNumberKeys([
    input.industry,
    input.specialization,
    String(input.yearsOfExperience),
    EXPERIENCE_LEVEL[yearsBucket(input.yearsOfExperience)],
  ]);
  let replacedNumbers = 0;

  const titles = uniqueBy(
    output.titles.map(tidy).filter((t) => t.length <= LIMITS.shortText),
    foldDiacritics,
    MAX.titles,
  );
  const summaries = uniqueBy(
    output.summaries
      .map(tidy)
      .filter((s) => s.length > 0 && s.length <= LIMITS.summary)
      .map((s) => {
        const guarded = guardNumbers(s, allowed);
        replacedNumbers += guarded.replaced;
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
      .map((c) => ({ ...c, issuer: c.issuer.slice(0, LIMITS.mediumText) })),
    (c) => foldDiacritics(c.name),
    MAX.certifications,
  );
  return { titles, summaries, skills, certifications, replacedNumbers };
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
      if (cleaned.titles.length === 0 && cleaned.summaries.length === 0) {
        throw new AiFailure('AI_OUTPUT_INVALID', {
          attempts: result.attempts,
          errorName: 'EmptyDraft',
          model: result.modelId,
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    const { replacedNumbers, ...suggestions } = cleaned;
    if (replacedNumbers > 0) {
      deps.logger.info('cv_ai_numbers_replaced', { requestId, feature: 'draft', replacedNumbers });
    }
    await recordAiRequest(res, deps, {
      status: 'success',
      usage: result.usage,
      attempts: result.attempts,
      model: result.modelId,
      fallbackFrom: result.fallbackFrom,
    });
    setModelHeaders(res, result.modelId, result.fallbackFrom);
    res.json(
      AiDraftResponseSchema.parse({
        requestId,
        ...suggestions,
        model: result.modelId,
        fallbackFrom: result.fallbackFrom,
      }),
    );
  };
}
