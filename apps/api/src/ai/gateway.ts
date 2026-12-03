import { Output, generateText } from 'ai';
import type { z } from 'zod';
import type { Logger } from '../lib/logger.js';
import { AiFailure, toAiFailure } from './errors.js';
import { FALLBACK_TIER, shouldFallback } from './fallback.js';
import type { ModelRegistry, ModelTier } from './providers.js';
import {
  DEFAULT_RETRY_POLICY,
  RetryFailure,
  withRetry,
  type RetryOptions,
  type RetryPolicy,
} from './retry.js';
import { lowestThinkingOptions } from './thinking.js';

export interface TokenUsage {
  inputTokens: number | null;
  /** Gồm cả token suy nghĩ (thinking), vì phần đó cũng bị tính phí. */
  outputTokens: number | null;
}

export interface StructuredRequest<T> {
  tier: ModelTier;
  /** 'lowest': đặt mức suy nghĩ thấp nhất model cho phép. */
  thinking: 'lowest' | 'default';
  instructions: string;
  prompt: string;
  schema: z.ZodType<T>;
  /** Tổng thời gian tối đa cho model của `tier`, tính cả các lần thử lại. */
  timeoutMs: number;
  /**
   * Thời gian tối đa cho lần gọi model dự phòng (xem ai/fallback.ts). Bỏ trống thì không tự chuyển.
   * Chỉ có tác dụng khi `tier` có model dự phòng (main → fast).
   */
  fallbackTimeoutMs?: number;
}

export interface StructuredResult<T> {
  output: T;
  usage: TokenUsage;
  /** Tổng số lần gọi provider, kể cả lần gọi model dự phòng. */
  attempts: number;
  provider: string;
  /** Model thực sự đã tạo ra kết quả. */
  modelId: string;
  /** Model ban đầu nếu đã tự chuyển model; null nếu không. */
  fallbackFrom: string | null;
}

export interface AiGateway {
  describe(tier: ModelTier): { provider: string; modelId: string };
  generateStructured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>>;
}

export interface GatewayOptions {
  logger: Logger;
  retry?: RetryPolicy;
  sleep?: RetryOptions['sleep'];
}

const NO_RETRY: RetryPolicy = { maxRetries: 0, baseDelayMs: 0, maxDelayMs: 0 };

/**
 * Điểm DUY NHẤT gọi model. Dùng generateText + Output.object (API của ai v7),
 * `instructions` thay cho `system`, tự retry khi provider quá tải và tự chuyển sang model fast
 * khi model main vẫn quá tải hoặc hết giờ. Không log prompt, output hay object lỗi gốc.
 */
export function createAiGateway(registry: ModelRegistry, options: GatewayOptions): AiGateway {
  const policy = options.retry ?? DEFAULT_RETRY_POLICY;

  /** Gọi một model (có retry theo `retryPolicy`); lỗi luôn được đổi sang AiFailure. */
  async function callModel<T>(
    request: StructuredRequest<T>,
    tier: ModelTier,
    timeoutMs: number,
    retryPolicy: RetryPolicy,
  ): Promise<Omit<StructuredResult<T>, 'fallbackFrom'>> {
    const { provider, modelId, model } = registry.resolve(tier);
    const providerOptions =
      request.thinking === 'lowest' ? lowestThinkingOptions(provider, modelId) : undefined;
    const deadline = AbortSignal.timeout(timeoutMs);
    let attempts = 0;

    try {
      const { value, attempts: used } = await withRetry(
        () => {
          attempts++;
          return generateText({
            model,
            instructions: request.instructions,
            prompt: request.prompt,
            output: Output.object({ schema: request.schema }),
            ...(providerOptions ? { providerOptions } : {}),
            maxRetries: 0,
            abortSignal: deadline,
          });
        },
        retryPolicy,
        {
          signal: deadline,
          ...(options.sleep ? { sleep: options.sleep } : {}),
          onRetry: ({ attempt, delayMs, status }) =>
            options.logger.warn('cv_ai_retry', {
              provider,
              model: modelId,
              attempt,
              delayMs,
              providerStatus: status ?? null,
            }),
        },
      );
      return {
        output: value.output as T,
        usage: {
          inputTokens: value.totalUsage.inputTokens ?? null,
          outputTokens: value.totalUsage.outputTokens ?? null,
        },
        attempts: used,
        provider,
        modelId,
      };
    } catch (error) {
      const cause = error instanceof RetryFailure ? error.cause : error;
      const failure = toAiFailure(cause, { timedOut: deadline.aborted, attempts });
      failure.meta.model = modelId;
      throw failure;
    }
  }

  return {
    describe(tier) {
      const { provider, modelId } = registry.resolve(tier);
      return { provider, modelId };
    },

    async generateStructured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>> {
      try {
        const result = await callModel(request, request.tier, request.timeoutMs, policy);
        return { ...result, fallbackFrom: null };
      } catch (error) {
        if (!(error instanceof AiFailure)) throw error;
        const fallbackTier = FALLBACK_TIER[request.tier];
        if (!fallbackTier || request.fallbackTimeoutMs === undefined || !shouldFallback(error)) {
          throw error;
        }
        const primaryModel = error.meta.model ?? registry.resolve(request.tier).modelId;
        const fallbackModel = registry.resolve(fallbackTier).modelId;
        if (fallbackModel === primaryModel) throw error;

        options.logger.warn('cv_ai_fallback', {
          model: fallbackModel,
          fallbackFrom: primaryModel,
          errorCode: error.code,
          attempts: error.meta.attempts,
        });
        // Gọi model dự phòng đúng MỘT lần, không retry, để không giữ người dùng chờ lâu
        try {
          const result = await callModel(
            request,
            fallbackTier,
            request.fallbackTimeoutMs,
            NO_RETRY,
          );
          return {
            ...result,
            attempts: error.meta.attempts + result.attempts,
            fallbackFrom: primaryModel,
          };
        } catch (fallbackError) {
          if (fallbackError instanceof AiFailure) {
            fallbackError.meta.attempts += error.meta.attempts;
            fallbackError.meta.fallbackFrom = primaryModel;
          }
          throw fallbackError;
        }
      }
    },
  };
}
