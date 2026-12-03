import { z } from 'zod';
import { CvCompactSchema } from '../compact.js';
import { LANGUAGES, TEMPLATES } from '../enums.js';
import { LIMITS } from '../limits.js';
import { ERROR_CODES, FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';
import { SkillsRequestSchema } from './skills.js';

/*
 * Schema I/O của các endpoint viết nội dung (Phase 2): /draft, /summary (stream), /rewrite-bullets.
 * Tên "AiDraft…" để không nhầm với bản nháp CV đã lưu (/api/cv-drafts).
 */

const SkillNameList = z.array(z.string().min(1).max(LIMITS.skillName));

// ---- POST /api/cv-ai/draft -------------------------------------------------------------

export const AiDraftRequestSchema = SkillsRequestSchema.pick({
  industry: true,
  specialization: true,
  yearsOfExperience: true,
  language: true,
})
  .extend({
    template: z.enum(TEMPLATES).meta({ description: 'Mẫu CV đã chọn (ảnh hưởng giọng văn).' }),
  })
  .meta({ id: 'AiDraftRequest' });
export type AiDraftRequest = z.output<typeof AiDraftRequestSchema>;

export const AiDraftResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    titles: z
      .array(z.string().min(1).max(LIMITS.shortText))
      .meta({ description: 'Gợi ý chức danh.' }),
    summaries: z
      .array(z.string().min(1).max(LIMITS.summary))
      .meta({ description: '2–3 phương án mục tiêu nghề nghiệp.' }),
    skills: z.object({ professional: SkillNameList, tools: SkillNameList, soft: SkillNameList }),
    certifications: z.array(
      z.object({
        name: z.string().min(1).max(LIMITS.mediumText),
        issuer: z.string().max(LIMITS.mediumText),
      }),
    ),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'AiDraftResponse' });
export type AiDraftResponse = z.output<typeof AiDraftResponseSchema>;

// ---- POST /api/cv-ai/summary (stream NDJSON) ---------------------------------------------

export const SUMMARY_TONES = ['professional', 'friendly', 'confident'] as const;
export type SummaryTone = (typeof SUMMARY_TONES)[number];
export const SUMMARY_TONE_LABELS: Record<SummaryTone, string> = {
  professional: 'Chuyên nghiệp',
  friendly: 'Thân thiện',
  confident: 'Tự tin',
};

export const SummaryRequestSchema = z
  .object({
    cv: CvCompactSchema,
    targetTitle: z.string().trim().max(LIMITS.shortText).default(''),
    tone: z.enum(SUMMARY_TONES).default('professional'),
    language: z.enum(LANGUAGES),
  })
  .meta({ id: 'SummaryRequest' });
export type SummaryRequest = z.output<typeof SummaryRequestSchema>;
export type SummaryRequestInput = z.input<typeof SummaryRequestSchema>;

/**
 * Mỗi dòng của stream là một sự kiện JSON (NDJSON):
 * start → nhiều delta → done; hoặc start → …delta → error nếu bị gián đoạn giữa chừng
 * (khi đó giao diện bỏ phần chữ đã nhận và cho bấm Thử lại; không ghép chữ của hai model).
 * Lỗi xảy ra TRƯỚC chữ đầu tiên được trả như các endpoint khác (JSON + HTTP status).
 */
export const SummaryStreamEventSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('start'),
      requestId: RequestIdSchema,
      model: ModelUsedSchema,
      fallbackFrom: FallbackFromSchema,
    }),
    z.object({ type: z.literal('delta'), text: z.string() }),
    z.object({ type: z.literal('done'), requestId: RequestIdSchema }),
    z.object({
      type: z.literal('error'),
      code: z.enum(ERROR_CODES),
      message: z.string(),
    }),
  ])
  .meta({ id: 'SummaryStreamEvent' });
export type SummaryStreamEvent = z.output<typeof SummaryStreamEventSchema>;

// ---- POST /api/cv-ai/rewrite-bullets ---------------------------------------------------

export const BULLET_SECTIONS = ['experience', 'project'] as const;

export const RewriteBulletsRequestSchema = z
  .object({
    section: z.enum(BULLET_SECTIONS),
    title: z
      .string()
      .trim()
      .max(LIMITS.mediumText)
      .default('')
      .meta({ description: 'Vị trí / tên dự án.' }),
    organization: z
      .string()
      .trim()
      .max(LIMITS.mediumText)
      .default('')
      .meta({ description: 'Công ty / khách hàng.' }),
    text: z
      .string()
      .trim()
      .min(1)
      .max(LIMITS.description)
      .meta({ description: 'Mô tả gốc do người dùng viết.' }),
    language: z.enum(LANGUAGES),
  })
  .meta({ id: 'RewriteBulletsRequest' });
export type RewriteBulletsRequest = z.output<typeof RewriteBulletsRequestSchema>;

export const RewriteBulletsResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    bullets: z.array(z.string().min(1).max(LIMITS.highlight)),
    hasPlaceholders: z
      .boolean()
      .meta({ description: 'true nếu có chỗ [ ] người dùng cần tự điền (ví dụ [X%]).' }),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'RewriteBulletsResponse' });
export type RewriteBulletsResponse = z.output<typeof RewriteBulletsResponseSchema>;
