import { z } from 'zod';
import { CvSchema } from '../cv.js';
import { LANGUAGES } from '../enums.js';
import { PARSE_SECTIONS } from '../parse-apply.js';
import { FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';

/*
 * Dịch toàn bộ CV (Phase 6): POST /api/cv-ai/translate-cv. Một lần dịch = 1 lượt.
 * Code chọn các ô cần dịch (không gửi họ tên, liên hệ, tên công ty/trường…), model dịch từng ô,
 * code kiểm từng ô (giữ số, placeholder, tên riêng); ô không đạt thì giữ bản gốc kèm lý do.
 * Người dùng xem lại theo mục rồi mới áp dụng (applyTranslation).
 */

/** Số ô tối đa và tổng số ký tự nội dung tối đa cho một lần dịch. */
export const TRANSLATE_MAX_FIELDS = 200;
export const TRANSLATE_MAX_CHARS = 15_000;

export const TranslateCvRequestSchema = z
  .object({
    cv: CvSchema,
    to: z.enum(LANGUAGES).meta({ description: 'Ngôn ngữ đích (thường là ngôn ngữ CV hiện tại).' }),
  })
  .meta({ id: 'TranslateCvRequest' });
export type TranslateCvRequest = z.output<typeof TranslateCvRequestSchema>;

export const TRANSLATE_STATUSES = ['translated', 'unchanged', 'kept'] as const;
export type TranslateStatus = (typeof TRANSLATE_STATUSES)[number];

export const TranslateItemSchema = z.object({
  field: z.string().meta({ description: 'Đường dẫn ô, ví dụ "work.0.highlights.1".' }),
  section: z.enum(PARSE_SECTIONS),
  original: z.string(),
  /** Bằng `original` khi status là unchanged hoặc kept. */
  translated: z.string(),
  status: z.enum(TRANSLATE_STATUSES).meta({
    description:
      'translated: đã dịch · unchanged: bản dịch giống bản gốc (tên riêng, thuật ngữ) · kept: giữ bản gốc vì bản dịch không qua kiểm tra (xem reason).',
  }),
  reason: z.string().optional(),
});
export type TranslateItem = z.output<typeof TranslateItemSchema>;

export const TranslateCvResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    to: z.enum(LANGUAGES),
    items: z.array(TranslateItemSchema),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'TranslateCvResponse' });
export type TranslateCvResponse = z.output<typeof TranslateCvResponseSchema>;
