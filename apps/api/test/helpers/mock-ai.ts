import type { LanguageModelV4CallOptions, LanguageModelV4GenerateResult } from '@ai-sdk/provider';
import { APICallError } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { createAiGateway, type AiGateway } from '../../src/ai/gateway.js';
import type { ModelRegistry, ModelTier } from '../../src/ai/providers.js';
import type { RetryPolicy } from '../../src/ai/retry.js';
import { createLogger, type Logger } from '../../src/lib/logger.js';

export const MODEL_IDS: Record<ModelTier, string> = {
  main: 'gemini-3.8-flash',
  fast: 'gemini-3.5-flash-lite',
};

/** Retry nhanh cho test: vẫn tối đa 2 lần thử lại nhưng không chờ thật. */
export const TEST_RETRY_POLICY: RetryPolicy = { maxRetries: 2, baseDelayMs: 1, maxDelayMs: 8000 };

export type DoGenerate = (
  options: LanguageModelV4CallOptions,
) => Promise<LanguageModelV4GenerateResult>;

/** Kết quả giả của model: trả `json` dưới dạng text, kèm số token. */
export function jsonResult(
  json: unknown,
  usage: { input?: number; output?: number; reasoning?: number } = {},
): LanguageModelV4GenerateResult {
  const output = usage.output ?? 40;
  return {
    content: [{ type: 'text', text: JSON.stringify(json) }],
    finishReason: { unified: 'stop', raw: 'STOP' },
    usage: {
      inputTokens: {
        total: usage.input ?? 120,
        noCache: usage.input ?? 120,
        cacheRead: 0,
        cacheWrite: undefined,
      },
      outputTokens: {
        total: output,
        text: output - (usage.reasoning ?? 0),
        reasoning: usage.reasoning ?? 0,
      },
    },
    warnings: [],
  };
}

/** Lỗi giả của provider (429 quá giới hạn, 503 quá tải…). Body chứa dữ liệu nhạy cảm để test không bị log. */
export function providerError(statusCode: number, extra: { retryDelaySeconds?: number } = {}) {
  return new APICallError({
    message: `Provider error ${statusCode} (secret prompt: minhanh.nguyen@example.com)`,
    url: 'https://provider.example.test/v1/generate',
    requestBodyValues: { prompt: 'CV content: minhanh.nguyen@example.com 0912000111' },
    statusCode,
    responseHeaders: {},
    responseBody:
      extra.retryDelaySeconds !== undefined
        ? JSON.stringify({ error: { details: [{ retryDelay: `${extra.retryDelaySeconds}s` }] } })
        : '{"error":{"message":"busy"}}',
    isRetryable: statusCode === 429 || statusCode >= 500,
  });
}

/** Ghép toàn bộ text trong prompt gửi cho model (để kiểm tra nội dung prompt). */
export function promptText(options: LanguageModelV4CallOptions): string {
  return options.prompt
    .map((message) =>
      typeof message.content === 'string'
        ? message.content
        : message.content.map((part) => ('text' in part ? part.text : '')).join(''),
    )
    .join('\n');
}

export function createMockModels(doGenerate: Partial<Record<ModelTier, DoGenerate>> = {}) {
  const fallback: DoGenerate = async () => jsonResult({ text: 'Kết quả giả.' });
  return {
    main: new MockLanguageModelV4({
      provider: 'google',
      modelId: MODEL_IDS.main,
      doGenerate: doGenerate.main ?? fallback,
    }),
    fast: new MockLanguageModelV4({
      provider: 'google',
      modelId: MODEL_IDS.fast,
      doGenerate: doGenerate.fast ?? fallback,
    }),
  };
}

export function createMockRegistry(models: Record<ModelTier, MockLanguageModelV4>): ModelRegistry {
  return {
    resolve: (tier) => ({ provider: 'google', modelId: MODEL_IDS[tier], model: models[tier] }),
  };
}

export function createTestGateway(
  models: Record<ModelTier, MockLanguageModelV4>,
  logger: Logger = createLogger({ silent: true }),
): AiGateway {
  return createAiGateway(createMockRegistry(models), {
    logger,
    retry: TEST_RETRY_POLICY,
    sleep: async () => undefined,
  });
}
