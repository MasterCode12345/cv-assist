import { z } from 'zod';
import { CvSchema } from '../cv.js';
import { YEARS_BUCKETS } from '../experience.js';
import { FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';

/*
 * So CV với tin tuyển dụng (Phase 6): POST /api/cv-ai/match.
 * 1. AI trích các yêu cầu của tin tuyển dụng (JD) thành danh sách có cấu trúc (cache theo JD).
 * 2. CODE so với CV (`matchCv`, chạy được trên trình duyệt): tỉ lệ theo từng nhóm, từ khóa đã có /
 *    còn thiếu. AI không chấm điểm.
 * 3. 2–3 gợi ý chỉnh sửa (code + AI), người dùng chọn Dùng / Bỏ. Không bao giờ thêm kỹ năng thiếu.
 * Yêu cầu về tuổi, giới tính, ngoại hình, hôn nhân không được dùng để so khớp.
 */

export const JOB_TEXT_MIN = 80;
export const JOB_TEXT_MAX = 8000;
/** Số từ khóa tối đa mỗi nhóm (bắt buộc / nên có). */
export const MATCH_MAX_SKILLS = 12;

export const JobInputSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(JOB_TEXT_MIN, `Nội dung tin tuyển dụng quá ngắn (cần ít nhất ${JOB_TEXT_MIN} ký tự).`)
      .max(JOB_TEXT_MAX, `Nội dung tin tuyển dụng tối đa ${JOB_TEXT_MAX} ký tự.`)
      .meta({
        description:
          'Nội dung tin tuyển dụng người dùng dán vào (không phải URL). Sau này có thể thêm `id` + `version` để vnejob truyền mã tin thay cho nội dung.',
      }),
  })
  .meta({ id: 'JobInput' });
export type JobInput = z.output<typeof JobInputSchema>;

export const MatchRequestSchema = z
  .object({
    cv: CvSchema,
    job: JobInputSchema,
  })
  .meta({ id: 'MatchRequest' });
export type MatchRequest = z.output<typeof MatchRequestSchema>;
export type MatchRequestInput = z.input<typeof MatchRequestSchema>;

// ---- Yêu cầu của tin tuyển dụng ----------------------------------------------------------------

export const EDUCATION_LEVELS = [
  'none',
  'vocational',
  'college',
  'bachelor',
  'master',
  'doctorate',
] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  none: 'Không yêu cầu',
  vocational: 'Trung cấp',
  college: 'Cao đẳng',
  bachelor: 'Đại học',
  master: 'Thạc sĩ',
  doctorate: 'Tiến sĩ',
};

/** Loại yêu cầu không được dùng để so khớp. */
export const EXCLUDED_CATEGORIES = ['age', 'gender', 'appearance', 'marital'] as const;
export type ExcludedCategory = (typeof EXCLUDED_CATEGORIES)[number];

export const EXCLUDED_CATEGORY_LABELS: Record<ExcludedCategory, string> = {
  age: 'Tuổi',
  gender: 'Giới tính',
  appearance: 'Ngoại hình',
  marital: 'Tình trạng hôn nhân',
};

export const JobSkillSchema = z.object({
  name: z.string().min(1).max(80).meta({ description: 'Từ khóa như sẽ viết trong CV.' }),
  aliases: z
    .array(z.string().min(1).max(80))
    .max(3)
    .meta({ description: 'Tên tương đương (viết tắt, tên đầy đủ, tên ở ngôn ngữ kia).' }),
});
export type JobSkill = z.output<typeof JobSkillSchema>;

export const JobRequirementsSchema = z
  .object({
    jobTitle: z.string().max(120),
    requiredSkills: z.array(JobSkillSchema).max(MATCH_MAX_SKILLS),
    preferredSkills: z.array(JobSkillSchema).max(MATCH_MAX_SKILLS),
    minYearsOfExperience: z
      .number()
      .min(0)
      .max(50)
      .meta({ description: 'Số năm kinh nghiệm tối thiểu; 0 = tin không yêu cầu.' }),
    education: z.object({
      level: z.enum(EDUCATION_LEVELS),
      fields: z.array(z.string().min(1).max(80)).max(6),
    }),
    languages: z
      .array(z.object({ language: z.string().min(1).max(60), level: z.string().max(80) }))
      .max(4),
    excluded: z
      .array(z.object({ category: z.enum(EXCLUDED_CATEGORIES), text: z.string().min(1).max(200) }))
      .max(10)
      .meta({ description: 'Yêu cầu về tuổi, giới tính, ngoại hình, hôn nhân: KHÔNG dùng để so.' }),
  })
  .meta({ id: 'JobRequirements' });
export type JobRequirements = z.output<typeof JobRequirementsSchema>;

// ---- Kết quả so khớp (tính bằng code: matchCv) --------------------------------------------------

export const MATCH_GROUPS = [
  'requiredSkills',
  'preferredSkills',
  'experience',
  'education',
  'languages',
] as const;
export type MatchGroupId = (typeof MATCH_GROUPS)[number];

export const MATCH_GROUP_LABELS: Record<MatchGroupId, string> = {
  requiredSkills: 'Kỹ năng bắt buộc',
  preferredSkills: 'Kỹ năng nên có',
  experience: 'Số năm kinh nghiệm',
  education: 'Học vấn',
  languages: 'Ngoại ngữ',
};

/** Trọng số khi gộp tỉ lệ chung (chỉ các nhóm tin tuyển dụng có yêu cầu). Tổng = 100. */
export const MATCH_WEIGHTS: Record<MatchGroupId, number> = {
  requiredSkills: 40,
  preferredSkills: 15,
  experience: 20,
  education: 10,
  languages: 15,
};

export const MatchKeywordSchema = z.object({
  name: z.string(),
  group: z.enum(['requiredSkills', 'preferredSkills', 'languages']),
  matched: z.boolean(),
  /** Ô của CV có từ khóa (để nhảy tới); chỉ khi matched. */
  field: z.string().optional(),
});
export type MatchKeyword = z.output<typeof MatchKeywordSchema>;

export const MatchGroupSchema = z.object({
  id: z.enum(MATCH_GROUPS),
  /** false: tin tuyển dụng không có yêu cầu này (không tính vào tỉ lệ chung). */
  applicable: z.boolean(),
  /** 0–1. */
  ratio: z.number().min(0).max(1),
  /** Mô tả ngắn: "3/5 kỹ năng", "CV: 2 năm · Yêu cầu: 3 năm". */
  detail: z.string(),
});
export type MatchGroup = z.output<typeof MatchGroupSchema>;

export const MatchResultSchema = z
  .object({
    /** Tỉ lệ chung 0–100 (trung bình có trọng số các nhóm áp dụng); null nếu không nhóm nào áp dụng. */
    score: z.number().int().min(0).max(100).nullable(),
    groups: z.array(MatchGroupSchema),
    keywords: z.array(MatchKeywordSchema),
    /**
     * Số năm kinh nghiệm cụ thể của CV dùng để so: số ghi trong mục tiêu, hoặc cộng từ ngày làm việc.
     * null khi CV chỉ có khoảng tự chọn ở định hướng (xem `cvYearsRange`) hoặc chưa rõ.
     */
    cvYears: z.number().min(0).nullable(),
    /**
     * Khoảng năm tự chọn ở định hướng ("3–5 năm": min 3, max 5; "Trên 10 năm": max null), khi CV
     * không ghi số cụ thể. Tỉ lệ nhóm kinh nghiệm tính theo `min`.
     */
    cvYearsRange: z
      .object({
        bucket: z.enum(YEARS_BUCKETS),
        min: z.number().min(0),
        max: z.number().min(0).nullable(),
      })
      .nullable(),
  })
  .meta({ id: 'MatchResult' });
export type MatchResult = z.output<typeof MatchResultSchema>;

// ---- Gợi ý chỉnh sửa --------------------------------------------------------------------------

export const MATCH_SUGGESTION_IDS = ['skills-order', 'label', 'summary'] as const;
export type MatchSuggestionId = (typeof MATCH_SUGGESTION_IDS)[number];

export const MatchSuggestionSchema = z.discriminatedUnion('kind', [
  z.object({
    id: z.literal('skills-order'),
    kind: z.literal('reorder-skills'),
    field: z.literal('skills'),
    title: z.string(),
    message: z.string(),
    /** Thứ tự id kỹ năng mới (chỉ các kỹ năng đã có trong CV). */
    order: z.array(z.string()),
    before: z.string(),
    after: z.string(),
  }),
  z.object({
    id: z.enum(['label', 'summary']),
    kind: z.literal('set-field'),
    field: z.enum(['basics.label', 'basics.summary']),
    title: z.string(),
    message: z.string(),
    before: z.string(),
    after: z.string(),
  }),
]);
export type MatchSuggestion = z.output<typeof MatchSuggestionSchema>;

export const MatchResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    requirements: JobRequirementsSchema,
    /** true: phần trích yêu cầu lấy từ cache (cùng tin tuyển dụng đã được phân tích). */
    requirementsCached: z.boolean(),
    match: MatchResultSchema,
    suggestions: z.array(MatchSuggestionSchema).max(3),
    warnings: z.array(z.string()),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'MatchResponse' });
export type MatchResponse = z.output<typeof MatchResponseSchema>;
