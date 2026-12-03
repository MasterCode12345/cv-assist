import { z } from 'zod';
import { LANGUAGES } from '../enums.js';
import { LIMITS } from '../limits.js';
import { FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';

/** Các thao tác của menu "Cải thiện". */
export const IMPROVE_ACTIONS = ['fix', 'professional', 'shorten', 'translate'] as const;
export type ImproveAction = (typeof IMPROVE_ACTIONS)[number];

/** Nhãn giao diện (tiếng Việt) cho từng thao tác. */
export const IMPROVE_ACTION_LABELS: Record<ImproveAction, string> = {
  fix: 'Sửa chính tả & ngữ pháp',
  professional: 'Viết chuyên nghiệp hơn',
  shorten: 'Viết ngắn gọn hơn',
  translate: 'Dịch',
};

/** POST /api/cv-ai/improve-text */
export const ImproveTextRequestSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1)
      .max(LIMITS.description)
      .meta({ description: `Đoạn văn cần cải thiện (tối đa ${LIMITS.description} ký tự).` }),
    action: z.enum(IMPROVE_ACTIONS),
    language: z.enum(LANGUAGES).meta({
      description:
        'Ngôn ngữ CV (ngôn ngữ đầu ra). Với action "translate" đây là ngôn ngữ đích. Với "fix" văn bản giữ nguyên ngôn ngữ gốc.',
    }),
  })
  .meta({ id: 'ImproveTextRequest' });
export type ImproveTextRequest = z.output<typeof ImproveTextRequestSchema>;

export const ImproveTextResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    text: z.string(),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'ImproveTextResponse' });
export type ImproveTextResponse = z.output<typeof ImproveTextResponseSchema>;
