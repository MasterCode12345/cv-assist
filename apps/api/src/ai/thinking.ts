import type { JSONValue } from 'ai';

export type ProviderOptions = Record<string, Record<string, JSONValue>>;

/**
 * Mức suy nghĩ (thinking) THẤP NHẤT mà từng model Gemini cho phép, lấy từ bảng năng lực
 * của @ai-sdk/google 4.0.128 (`thinkingLevels`). Ví dụ gemini-3.8-flash không có "minimal",
 * thấp nhất là "low"; gemini-3.5-flash-lite có "minimal".
 * Khi đổi sang model mới, kiểm tra lại bảng này (xem docs/cv-assist/PLAN.md, Phase 1).
 */
export const GEMINI_LOWEST_THINKING_LEVEL: Readonly<Record<string, 'minimal' | 'low'>> = {
  'gemini-4-argon': 'minimal',
  'gemini-4-carbon': 'minimal',
  'gemini-4-hydrogen': 'low',
  'gemini-4-neon': 'low',
  'gemini-3.8-flash': 'low',
  'gemini-3.7-flash': 'low',
  'gemini-3.6-flash': 'minimal',
  'gemini-3.5-flash': 'minimal',
  'gemini-3.5-flash-lite': 'minimal',
  'gemini-3.1-pro-preview': 'low',
  'gemini-3.1-flash-lite-preview': 'minimal',
  'gemini-3-pro-preview': 'low',
  'gemini-3-flash-preview': 'minimal',
  'gemini-flash-latest': 'low',
  'gemini-flash-lite-latest': 'minimal',
  'gemini-pro-latest': 'minimal',
};

/**
 * providerOptions để đặt mức suy nghĩ thấp nhất cho model đang dùng.
 * - Gemini 3+: thinkingLevel thấp nhất model cho phép; model chưa có trong bảng dùng "low"
 *   (mức mà mọi model Gemini 3+ trong bảng đều hỗ trợ).
 * - Gemini 2.5: thinkingBudget tối thiểu (flash: 0, pro: 128).
 * - Anthropic: extended thinking chỉ bật khi được yêu cầu, nên mặc định đã là thấp nhất.
 * - OpenAI: chưa cấu hình (mỗi model reasoning có thang mức riêng; provider mặc định là Google).
 */
export function lowestThinkingOptions(
  provider: string,
  modelId: string,
): ProviderOptions | undefined {
  if (provider !== 'google') return undefined;
  const level = GEMINI_LOWEST_THINKING_LEVEL[modelId];
  if (level) return { google: { thinkingConfig: { thinkingLevel: level } } };
  if (/^gemini-2\.5-pro/.test(modelId)) {
    return { google: { thinkingConfig: { thinkingBudget: 128 } } };
  }
  if (/^gemini-2\.5-flash/.test(modelId)) {
    return { google: { thinkingConfig: { thinkingBudget: 0 } } };
  }
  if (/^gemini-2\./.test(modelId)) return undefined; // Gemini 2.0 không có chế độ suy nghĩ
  return { google: { thinkingConfig: { thinkingLevel: 'low' } } };
}
