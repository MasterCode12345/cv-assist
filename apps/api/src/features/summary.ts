import {
  ERROR_MESSAGES_VI,
  SummaryRequestSchema,
  type SummaryStreamEvent,
} from '@cv-assist/cv-schema';
import type { RequestHandler, Response } from 'express';
import { AiFailure } from '../ai/errors.js';
import { STREAM_TIMEOUTS } from '../ai/timeouts.js';
import { summaryPrompt } from '../prompts/index.js';
import { renderCompactCv } from '../prompts/summary.prompt.js';
import { findUnsupportedCredentials } from '../services/credential-guard.js';
import { setQuotaHeaders } from '../services/quota.js';
import {
  createYearsStreamGuard,
  summaryExperience,
  yearNumbersIn,
} from '../services/summary-guard.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';

export const NDJSON_CONTENT_TYPE = 'application/x-ndjson; charset=utf-8';

/** Câu báo khi kết quả bị bỏ vì tự thêm bằng cấp / trường học mà CV chưa có. */
export const UNSUPPORTED_CREDENTIALS_MESSAGE =
  'AI đã tự thêm bằng cấp hoặc trường học mà CV của bạn chưa có, nên kết quả này bị bỏ. Vui lòng bấm Thử lại.';

function send(res: Response, event: SummaryStreamEvent): void {
  res.write(`${JSON.stringify(event)}\n`);
}

/**
 * POST /api/cv-ai/summary: viết mục tiêu nghề nghiệp, trả về dạng stream NDJSON (mỗi dòng một sự kiện).
 * - Lỗi trước chữ đầu tiên (kể cả sau khi đã tự chuyển sang model fast): trả JSON lỗi + HTTP status như
 *   mọi endpoint khác.
 * - Lỗi giữa chừng: gửi sự kiện { type: 'error', code: 'AI_INTERRUPTED' } rồi đóng stream; giao diện bỏ
 *   phần chữ đã nhận và cho bấm Thử lại. Không ghép chữ của hai model.
 * - Viết xong mà có bằng cấp / trường học CV chưa có ("Cử nhân…", "tốt nghiệp Đại học…"): gửi
 *   { type: 'error', code: 'AI_OUTPUT_INVALID' } thay cho done, hoàn lượt; giao diện bỏ kết quả như trên.
 * - Số năm kinh nghiệm: chữ đi qua `createYearsStreamGuard` trước khi gửi. CV chỉ có khoảng chọn ở
 *   định hướng ("3–5 năm") thì số năm cụ thể người dùng chưa ghi thành đúng khoảng hoặc `[X]`. Câu có
 *   chữ số được giữ lại tới hết câu rồi mới gửi.
 */
export function summaryHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước summaryHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = SummaryRequestSchema.parse(req.body);
    useModel(res, ai, summaryPrompt.tier);

    // Người dùng đóng kết nối (bấm Dừng, rời trang) thì hủy luôn lệnh gọi model
    const clientGone = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) clientGone.abort();
    });

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let stream;
    try {
      stream = await ai.streamText({
        tier: summaryPrompt.tier,
        thinking: summaryPrompt.thinking,
        ...STREAM_TIMEOUTS.summary,
        signal: clientGone.signal,
        ...summaryPrompt.build(input),
      });
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    setModelHeaders(res, stream.modelId, stream.fallbackFrom);
    res.status(200);
    res.setHeader('content-type', NDJSON_CONTENT_TYPE);
    res.setHeader('cache-control', 'no-cache, no-transform');
    res.setHeader('x-accel-buffering', 'no');
    res.flushHeaders();
    send(res, {
      type: 'start',
      requestId,
      model: stream.modelId,
      fallbackFrom: stream.fallbackFrom,
    });
    // Số "N năm" người dùng tự ghi trong CV (không tính nhóm năm ở định hướng): câu nêu đúng số này thì giữ
    const supported = yearNumbersIn([
      renderCompactCv({ ...input.cv, target: { ...input.cv.target, yearsOfExperience: null } }),
    ]);
    const years = createYearsStreamGuard(summaryExperience(input.cv), input.language, {
      supported,
    });
    let fullText = '';
    const sendText = (text: string) => {
      if (!text) return;
      fullText += text;
      send(res, { type: 'delta', text });
    };
    sendText(years.push(stream.firstChunk));

    try {
      for await (const text of stream.rest) sendText(years.push(text));
      const rest = years.end();
      sendText(rest.text);
      if (rest.fixed > 0) {
        deps.logger.info('cv_ai_output_cleaned', {
          requestId,
          feature: 'summary',
          fixedYears: rest.fixed,
        });
      }
      const sources = [renderCompactCv(input.cv), input.targetTitle];
      if (findUnsupportedCredentials(fullText, sources).length > 0) {
        await deps.quota.release(reservation);
        await recordAiRequest(res, deps, {
          status: 'error',
          errorCode: 'AI_OUTPUT_INVALID',
          errorName: 'UnsupportedCredentials',
          usage: await stream.usage(),
          attempts: stream.attempts,
          model: stream.modelId,
          fallbackFrom: stream.fallbackFrom,
        });
        send(res, {
          type: 'error',
          code: 'AI_OUTPUT_INVALID',
          message: UNSUPPORTED_CREDENTIALS_MESSAGE,
        });
        return;
      }
      await recordAiRequest(res, deps, {
        status: 'success',
        usage: await stream.usage(),
        attempts: stream.attempts,
        model: stream.modelId,
        fallbackFrom: stream.fallbackFrom,
      });
      send(res, { type: 'done', requestId });
    } catch (error) {
      const cancelled = clientGone.signal.aborted;
      // Lỗi giữa chừng do provider: không tính lượt. Người dùng tự hủy: vẫn tính (model đã chạy).
      if (!cancelled) await deps.quota.release(reservation);
      await recordAiRequest(res, deps, {
        status: 'error',
        errorCode: cancelled ? 'CANCELLED' : 'AI_INTERRUPTED',
        attempts: stream.attempts,
        model: stream.modelId,
        fallbackFrom: stream.fallbackFrom,
        ...(error instanceof AiFailure
          ? {
              errorName: error.meta.errorName,
              ...(error.meta.providerStatus !== undefined
                ? { providerStatus: error.meta.providerStatus }
                : {}),
            }
          : {}),
      });
      if (!cancelled) {
        send(res, {
          type: 'error',
          code: 'AI_INTERRUPTED',
          message: ERROR_MESSAGES_VI.AI_INTERRUPTED,
        });
      }
    } finally {
      res.end();
    }
  };
}
