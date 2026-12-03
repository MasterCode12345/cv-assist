import { Output, generateText, streamText, type ModelMessage } from 'ai';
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

/** File đính kèm gửi cho model (PDF, ảnh). Chỉ nằm trong bộ nhớ. */
export interface AttachedFile {
  data: Uint8Array;
  mediaType: string;
}

export interface StructuredRequest<T> {
  tier: ModelTier;
  /** 'lowest': đặt mức suy nghĩ thấp nhất model cho phép. */
  thinking: 'lowest' | 'default';
  instructions: string;
  prompt: string;
  /** File gửi kèm sau `prompt` trong cùng một message của người dùng (/parse: PDF, ảnh). */
  files?: readonly AttachedFile[];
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

export interface TextStreamRequest {
  tier: ModelTier;
  thinking: 'lowest' | 'default';
  instructions: string;
  prompt: string;
  /** Thời gian tối đa tới khi có chữ đầu tiên, tính cả các lần thử lại. */
  firstChunkTimeoutMs: number;
  /** Thời gian tới chữ đầu tiên của model dự phòng. Bỏ trống thì không tự chuyển model. */
  fallbackFirstChunkTimeoutMs?: number;
  /** Tổng thời gian tối đa của cả stream (kể cả phần chờ chữ đầu tiên). */
  totalTimeoutMs: number;
  /** Hủy khi người dùng đóng kết nối (không chuyển model, không thử lại). */
  signal?: AbortSignal;
}

export interface TextStreamResult {
  provider: string;
  modelId: string;
  fallbackFrom: string | null;
  attempts: number;
  /** Đoạn chữ đầu tiên (đã nhận trước khi trả kết quả này). */
  firstChunk: string;
  /** Các đoạn chữ tiếp theo. Lỗi giữa chừng ném AiFailure (KHÔNG chuyển model giữa chừng). */
  rest: AsyncIterable<string>;
  /** Số token khi stream đã kết thúc (null nếu provider không báo). */
  usage(): Promise<TokenUsage>;
}

export interface AiGateway {
  describe(tier: ModelTier): { provider: string; modelId: string };
  generateStructured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>>;
  /**
   * Stream văn bản thuần. Model main lỗi TRƯỚC chữ đầu tiên (sau retry) thì tự chuyển sang model
   * fast một lần; đã có chữ rồi mà lỗi thì ném lỗi cho phía gọi xử lý (không ghép chữ của hai model).
   */
  streamText(request: TextStreamRequest): Promise<TextStreamResult>;
}

export interface GatewayOptions {
  logger: Logger;
  retry?: RetryPolicy;
  sleep?: RetryOptions['sleep'];
}

const NO_RETRY: RetryPolicy = { maxRetries: 0, baseDelayMs: 0, maxDelayMs: 0 };

/** Prompt dạng chuỗi, hoặc một message gồm chữ + file khi có file đính kèm. */
function promptWithFiles(
  prompt: string,
  files: readonly AttachedFile[] = [],
): string | ModelMessage[] {
  if (files.length === 0) return prompt;
  return [
    {
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        ...files.map((file) => ({
          type: 'file' as const,
          data: file.data,
          mediaType: file.mediaType,
        })),
      ],
    },
  ];
}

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
            prompt: promptWithFiles(request.prompt, request.files),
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

  /** Mở stream của một model và đợi tới chữ đầu tiên (có retry theo `retryPolicy`). */
  async function openStream(
    request: TextStreamRequest,
    tier: ModelTier,
    firstChunkTimeoutMs: number,
    retryPolicy: RetryPolicy,
    total: AbortSignal,
  ): Promise<Omit<TextStreamResult, 'fallbackFrom'>> {
    const { provider, modelId, model } = registry.resolve(tier);
    const providerOptions =
      request.thinking === 'lowest' ? lowestThinkingOptions(provider, modelId) : undefined;
    const firstChunkDeadline = AbortSignal.timeout(firstChunkTimeoutMs);
    let attempts = 0;

    try {
      const { value: opened, attempts: used } = await withRetry(
        async () => {
          attempts++;
          // Hạn "chờ chữ đầu tiên" chỉ áp dụng tới khi có chữ; sau đó chỉ còn hạn tổng
          const gate = new AbortController();
          const closeGate = () => gate.abort(firstChunkDeadline.reason);
          if (firstChunkDeadline.aborted) closeGate();
          else firstChunkDeadline.addEventListener('abort', closeGate, { once: true });
          const signals = [total, gate.signal, ...(request.signal ? [request.signal] : [])];
          const result = streamText({
            model,
            instructions: request.instructions,
            prompt: request.prompt,
            ...(providerOptions ? { providerOptions } : {}),
            maxRetries: 0,
            abortSignal: AbortSignal.any(signals),
            // Mặc định AI SDK in object lỗi ra console (lộ prompt): tắt, lỗi được xử lý bên dưới
            onError: () => undefined,
          });
          const iterator = result.fullStream[Symbol.asyncIterator]();
          try {
            for (;;) {
              const next = await iterator.next();
              if (next.done) {
                throw new AiFailure('AI_OUTPUT_INVALID', { attempts, errorName: 'EmptyStream' });
              }
              const part = next.value;
              if (part.type === 'text-delta' && part.text) {
                firstChunkDeadline.removeEventListener('abort', closeGate);
                return { result, iterator, firstChunk: part.text };
              }
              if (part.type === 'error') throw part.error;
              if (part.type === 'abort') throw new DOMException('Stream aborted', 'AbortError');
            }
          } catch (error) {
            await iterator.return?.();
            throw error;
          }
        },
        retryPolicy,
        {
          signal: firstChunkDeadline,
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

      async function* rest(): AsyncGenerator<string> {
        try {
          for (;;) {
            const next = await opened.iterator.next();
            if (next.done) return;
            const part = next.value;
            if (part.type === 'text-delta') {
              if (part.text) yield part.text;
            } else if (part.type === 'error') {
              throw part.error;
            } else if (part.type === 'abort') {
              throw new DOMException('Stream aborted', 'AbortError');
            }
          }
        } catch (error) {
          const failure = toAiFailure(error, { timedOut: total.aborted, attempts: used });
          failure.meta.model = modelId;
          throw failure;
        }
      }

      return {
        provider,
        modelId,
        attempts: used,
        firstChunk: opened.firstChunk,
        rest: rest(),
        async usage() {
          try {
            const usage = await opened.result.totalUsage;
            return {
              inputTokens: usage.inputTokens ?? null,
              outputTokens: usage.outputTokens ?? null,
            };
          } catch {
            return { inputTokens: null, outputTokens: null };
          }
        },
      };
    } catch (error) {
      const cause = error instanceof RetryFailure ? error.cause : error;
      const failure = toAiFailure(cause, {
        timedOut: firstChunkDeadline.aborted || total.aborted,
        attempts,
      });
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

    async streamText(request: TextStreamRequest): Promise<TextStreamResult> {
      const total = AbortSignal.timeout(request.totalTimeoutMs);
      try {
        const opened = await openStream(
          request,
          request.tier,
          request.firstChunkTimeoutMs,
          policy,
          total,
        );
        return { ...opened, fallbackFrom: null };
      } catch (error) {
        if (!(error instanceof AiFailure) || request.signal?.aborted) throw error;
        const fallbackTier = FALLBACK_TIER[request.tier];
        if (
          !fallbackTier ||
          request.fallbackFirstChunkTimeoutMs === undefined ||
          !shouldFallback(error)
        ) {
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
        try {
          const opened = await openStream(
            request,
            fallbackTier,
            request.fallbackFirstChunkTimeoutMs,
            NO_RETRY,
            total,
          );
          return {
            ...opened,
            attempts: error.meta.attempts + opened.attempts,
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
