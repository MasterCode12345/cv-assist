import { z } from 'zod';
import { CvSchema } from '../cv.js';
import { EDITOR_TAB_IDS } from '../enums.js';
import { FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';

/*
 * Kiểm tra CV (Phase 4).
 * - Phần chấm điểm chạy bằng code (`reviewCv` trong package): chạy ngay trên trình duyệt mỗi khi
 *   người dùng sửa CV, không tốn lượt AI. Điểm 0–100 = tổng trọng số các mục đạt / tổng trọng số
 *   các mục đang áp dụng (mục chưa có gì để kiểm, ví dụ "liên hệ hợp lệ" khi chưa có liên hệ, không
 *   bị tính là trượt).
 * - POST /api/cv-ai/review: chỉ khi người dùng bấm "Nhận góp ý từ AI" (1 lượt). Trả lại điểm và các
 *   mục kiểm tra (tính bằng cùng hàm `reviewCv`) kèm 3–5 góp ý của AI. AI không chấm điểm.
 */

/** Các mục kiểm tra, theo thứ tự hiển thị. Trọng số nằm trong REVIEW_WEIGHTS (review/rules.ts). */
export const REVIEW_CHECK_IDS = [
  'sections.name',
  'sections.contact',
  'sections.summary',
  'sections.experience',
  'sections.education',
  'sections.skills',
  'contact.valid',
  'summary.length',
  'bullets.actionVerb',
  'bullets.metrics',
  'bullets.length',
  'dates.consistent',
  'text.placeholders',
  'text.clean',
  'text.language',
  'length.total',
] as const;
export type ReviewCheckId = (typeof REVIEW_CHECK_IDS)[number];

export const ReviewIssueSchema = z
  .object({
    /** Đường dẫn trường cần sửa ("work.0.highlights.2"); không có nếu là việc của cả CV. */
    field: z.string().optional(),
    /** Việc cần làm, tiếng Việt. */
    message: z.string(),
    /** Đoạn chữ liên quan để người dùng nhận ra chỗ đó. */
    excerpt: z.string().optional(),
  })
  .meta({ id: 'ReviewIssue' });
export type ReviewIssue = z.output<typeof ReviewIssueSchema>;

export const ReviewCheckSchema = z
  .object({
    id: z.enum(REVIEW_CHECK_IDS),
    /** Tên mục kiểm tra, tiếng Việt. */
    label: z.string(),
    /** Trọng số của mục này (tổng các mục = 100). */
    weight: z.number().int().positive(),
    /**
     * false: chưa có gì để kiểm (ví dụ chưa có gạch đầu dòng thì không xét động từ mở đầu).
     * Mục không áp dụng không tính vào điểm, cũng không bị coi là trượt.
     */
    applicable: z.boolean(),
    /** Đạt. Luôn false khi `applicable` = false. */
    passed: z.boolean(),
    /** Một dòng tóm tắt tình trạng, ví dụ "6/8 gạch đầu dòng có số liệu (75%)". */
    detail: z.string(),
    /** Các chỗ cần sửa (tối đa 8 chỗ đầu, chỗ thứ 9 trở đi gộp thành một dòng "Và N chỗ khác"). */
    issues: z.array(ReviewIssueSchema),
    /** Tổng số chỗ cần sửa (kể cả phần đã gộp). */
    issueCount: z.number().int().min(0),
  })
  .meta({ id: 'ReviewCheck' });
export type ReviewCheck = z.output<typeof ReviewCheckSchema>;

export const ReviewScoreSchema = z.object({
  /** 0–100, chỉ tính bằng code, trên các mục đang áp dụng. */
  score: z.number().int().min(0).max(100),
  /**
   * CV đã có nội dung đáng kể (họ tên hoặc ít nhất một mục). false: giao diện chưa nên hiện điểm,
   * chỉ gợi ý vài việc nên làm trước (`reviewFirstSteps`).
   */
  ready: z.boolean(),
  checks: z.array(ReviewCheckSchema),
});
export type ReviewResult = z.output<typeof ReviewScoreSchema>;

// ---- POST /api/cv-ai/review ------------------------------------------------------------

export const ReviewRequestSchema = z
  .object({
    cv: CvSchema.meta({
      description:
        'CV đang soạn. Nên gửi `basics.image` rỗng (ảnh không dùng để chấm và làm body nặng). Server tự bỏ thông tin cá nhân trước khi gửi cho AI.',
    }),
  })
  .meta({ id: 'ReviewRequest' });
export type ReviewRequest = z.output<typeof ReviewRequestSchema>;
export type ReviewRequestInput = z.input<typeof ReviewRequestSchema>;

export const ReviewSuggestionSchema = z
  .object({
    /** Đường dẫn trường góp ý nhắm tới, ví dụ "work.0.highlights.1", "basics.summary", "skills". */
    field: z.string(),
    /** Tab của trình soạn chứa trường đó. */
    section: z.enum(EDITOR_TAB_IDS),
    /** Góp ý, tiếng Việt. */
    message: z.string(),
    /** Câu ví dụ viết theo ngôn ngữ CV; '' nếu không có. Số liệu không có trong CV là placeholder [X]. */
    example: z.string(),
  })
  .meta({ id: 'ReviewSuggestion' });
export type ReviewSuggestion = z.output<typeof ReviewSuggestionSchema>;

export const ReviewResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    score: ReviewScoreSchema.shape.score,
    ready: ReviewScoreSchema.shape.ready,
    checks: ReviewScoreSchema.shape.checks,
    suggestions: z
      .array(ReviewSuggestionSchema)
      .meta({ description: 'Góp ý của AI (thường 3–5), đã được code kiểm tra.' }),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'ReviewResponse' });
export type ReviewResponse = z.output<typeof ReviewResponseSchema>;
