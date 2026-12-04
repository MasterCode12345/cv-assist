import { randomUUID } from 'node:crypto';
import { HEADERS, isTestUserId } from '@cv-assist/cv-schema';
import type { RequestHandler, Response } from 'express';
import type { AiGateway, TokenUsage } from '../ai/gateway.js';
import type { ModelTier } from '../ai/providers.js';
import type { AiRequestStatus } from '../db/schema.js';
import { AppError } from '../lib/errors.js';
import { PROMPT_VERSION } from '../prompts/index.js';
import type { AiFeature } from '../services/stores.js';
import type { FeatureDeps } from './deps.js';

/*
 * Vòng đời một request AI: mỗi request vào endpoint AI ghi ĐÚNG MỘT dòng cv_ai_requests,
 * dù kết thúc bằng thành công, trúng cache, hết lượt, lỗi validate, AI tắt hay lỗi provider.
 * Dòng log chỉ chứa thông tin meta, không bao giờ chứa nội dung người dùng gửi lên.
 */

export interface AiRequestState {
  requestId: string;
  feature: AiFeature;
  startedAt: number;
  provider: string | null;
  model: string | null;
  recorded: boolean;
}

export interface AiOutcome {
  status: AiRequestStatus;
  errorCode?: string | null;
  usage?: TokenUsage;
  attempts?: number;
  providerStatus?: number;
  /** Tên lớp lỗi gốc (không có message). */
  errorName?: string;
  /** Model thực sự đã dùng (ghi đè model dự kiến của tier). */
  model?: string;
  /** Model ban đầu nếu đã tự chuyển model. */
  fallbackFrom?: string | null;
}

type RecordDeps = Pick<FeatureDeps, 'stores' | 'logger'> &
  Partial<Pick<FeatureDeps, 'mockProvider'>>;

export function beginAiRequest(feature: AiFeature, deps: RecordDeps): RequestHandler {
  return (_req, res, next) => {
    const state: AiRequestState = {
      requestId: randomUUID(),
      feature,
      startedAt: performance.now(),
      provider: null,
      model: null,
      recorded: false,
    };
    res.locals.aiRequest = state;
    res.setHeader(HEADERS.requestId, state.requestId);
    // Lưới an toàn: nếu response kết thúc mà chưa ghi log (đường đi ngoài dự kiến) thì ghi tại đây
    res.on('finish', () => {
      if (state.recorded) return;
      const status: AiRequestStatus =
        res.statusCode === 429 ? 'rate_limited' : res.statusCode < 400 ? 'success' : 'error';
      void recordAiRequest(res, deps, { status });
    });
    next();
  };
}

/** Gắn provider/model của tier sẽ dùng vào request hiện tại (để ghi log). */
export function useModel(res: Response, ai: AiGateway, tier: ModelTier): void {
  const state = res.locals.aiRequest;
  if (!state) return;
  const { provider, modelId } = ai.describe(tier);
  state.provider = provider;
  state.model = modelId;
}

export async function recordAiRequest(
  res: Response,
  deps: RecordDeps,
  outcome: AiOutcome,
): Promise<void> {
  const state = res.locals.aiRequest;
  if (!state || state.recorded) return;
  state.recorded = true;

  const latencyMs = Math.round(performance.now() - state.startedAt);
  const userId: string = res.locals.userId ?? 'unknown';
  const row = {
    id: state.requestId,
    userId,
    feature: state.feature,
    provider: state.provider,
    model: outcome.model ?? state.model,
    fallbackFrom: outcome.fallbackFrom ?? null,
    promptVersion: PROMPT_VERSION,
    inputTokens: outcome.usage?.inputTokens ?? null,
    outputTokens: outcome.usage?.outputTokens ?? null,
    latencyMs,
    status: outcome.status,
    errorCode: outcome.errorCode ?? null,
    isTest: Boolean(deps.mockProvider) || state.provider === 'mock' || isTestUserId(userId),
  };
  deps.logger.info('cv_ai_request', {
    requestId: row.id,
    feature: row.feature,
    provider: row.provider,
    model: row.model,
    fallbackFrom: row.fallbackFrom,
    promptVersion: row.promptVersion,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    latencyMs,
    status: row.status,
    errorCode: row.errorCode,
    ...(row.isTest ? { isTest: true } : {}),
    ...(outcome.attempts !== undefined ? { attempts: outcome.attempts } : {}),
    ...(outcome.providerStatus !== undefined ? { providerStatus: outcome.providerStatus } : {}),
    ...(outcome.errorName !== undefined ? { errorName: outcome.errorName } : {}),
  });
  try {
    await deps.stores.requestLog.insert(row);
  } catch (error) {
    deps.logger.error('cv_ai_request_log_failed', {
      requestId: row.id,
      errorName: error instanceof Error ? error.name : typeof error,
    });
  }
}

/** Header cho biết model thực sự đã dùng (và model ban đầu nếu đã tự chuyển). */
export function setModelHeaders(res: Response, model: string, fallbackFrom: string | null): void {
  res.setHeader(HEADERS.model, model);
  if (fallbackFrom) res.setHeader(HEADERS.modelFallbackFrom, fallbackFrom);
}

/** Chặn khi CV_AI_ENABLED=false. */
export function requireAi(deps: Pick<FeatureDeps, 'ai'>): RequestHandler {
  return (_req, _res, next) => {
    next(deps.ai ? undefined : new AppError('AI_DISABLED'));
  };
}

export function requestIdOf(res: Response): string {
  const state = res.locals.aiRequest;
  if (!state) throw new Error('beginAiRequest chưa chạy cho route này.');
  return state.requestId;
}
