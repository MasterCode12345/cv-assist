import { ImproveTextRequestSchema, ImproveTextResponseSchema } from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AiFailure } from '../ai/errors.js';
import { improveTextPrompt } from '../prompts/index.js';
import { setQuotaHeaders } from '../services/quota.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { checkChargedResponse } from './respond.js';

/** POST /api/cv-ai/improve-text: sửa lỗi, viết chuyên nghiệp hơn, rút gọn, dịch. */
export function improveTextHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước improveTextHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = ImproveTextRequestSchema.parse(req.body);
    const tier = improveTextPrompt.tierFor(input.action);
    useModel(res, ai, tier);

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let result;
    let text: string;
    try {
      result = await ai.generateStructured({
        tier,
        thinking: improveTextPrompt.thinking,
        // model main có fallbackTimeoutMs: quá tải/hết giờ thì tự chuyển sang model fast
        ...improveTextPrompt.timeoutsFor(input.action),
        schema: improveTextPrompt.schema,
        ...improveTextPrompt.build(input),
      });
      text = result.output.text.trim();
      if (!text) {
        throw new AiFailure('AI_OUTPUT_INVALID', {
          attempts: result.attempts,
          errorName: 'EmptyOutput',
          model: result.modelId,
          ...(result.fallbackFrom ? { fallbackFrom: result.fallbackFrom } : {}),
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    const payload = await checkChargedResponse(deps, reservation, ImproveTextResponseSchema, {
      requestId,
      text,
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
