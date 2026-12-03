import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import { providerApiKey, type Env } from '../config/env.js';
import { createMockLanguageModel } from './mock-provider.js';

/** main: bóc tách và viết nội dung; fast: tác vụ nhẹ (gợi ý kỹ năng, sửa chính tả). */
export type ModelTier = 'main' | 'fast';

export interface ResolvedModel {
  provider: string;
  modelId: string;
  model: LanguageModel;
}

export interface ModelRegistry {
  resolve(tier: ModelTier): ResolvedModel;
}

/**
 * Chọn provider theo CV_AI_PROVIDER và model theo CV_AI_MODEL / CV_AI_MODEL_FAST.
 * API key được truyền thẳng vào provider; không đọc lại từ process.env và không bao giờ log.
 */
export function createModelRegistry(env: Env): ModelRegistry {
  const apiKey = providerApiKey(env);
  const modelIds: Record<ModelTier, string | undefined> = {
    main: env.CV_AI_MODEL,
    fast: env.CV_AI_MODEL_FAST,
  };
  const provider = env.CV_AI_PROVIDER;
  if (provider === 'mock') {
    modelIds.main ??= 'mock-main';
    modelIds.fast ??= 'mock-fast';
  }
  const factory: (modelId: string) => LanguageModel =
    provider === 'google'
      ? createGoogleGenerativeAI({ apiKey })
      : provider === 'openai'
        ? createOpenAI({ apiKey })
        : provider === 'anthropic'
          ? createAnthropic({ apiKey })
          : createMockLanguageModel;

  return {
    resolve(tier) {
      const modelId = modelIds[tier];
      if (!modelId) throw new Error(`Chưa cấu hình model cho tier "${tier}".`);
      return { provider, modelId, model: factory(modelId) };
    },
  };
}
