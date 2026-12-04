import { z } from 'zod';

/*
 * Thống kê sử dụng cho quản trị (Phase 5): GET /admin/cv-ai/stats, bảo vệ bằng CV_ADMIN_KEY
 * (header x-admin-key), khác khóa dịch vụ. Chỉ có số liệu meta từ cv_ai_requests và
 * cv_ai_feedback: không có nội dung CV, không có id người dùng.
 */

/** Các tính năng AI (cột `feature` của cv_ai_requests). */
export const AI_FEATURES = [
  'skills',
  'improve-text',
  'draft',
  'summary',
  'rewrite-bullets',
  'parse',
  'review',
  'match',
  'translate-cv',
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  skills: 'Gợi ý kỹ năng',
  'improve-text': 'Cải thiện đoạn văn',
  draft: 'Gợi ý khi tạo CV',
  summary: 'Viết mục tiêu',
  'rewrite-bullets': 'Viết gạch đầu dòng',
  parse: 'Bóc tách CV',
  review: 'Góp ý CV',
  match: 'So với tin tuyển dụng',
  'translate-cv': 'Dịch toàn bộ CV',
};

/** Ngày được tính theo giờ Việt Nam (như hạn mức lượt AI). */
export const STATS_TIME_ZONE = 'Asia/Ho_Chi_Minh';
/** Khoảng ngày dài nhất cho một lần xem. */
export const STATS_MAX_DAYS = 366;
/** Không chọn ngày thì xem 7 ngày gần nhất (tính cả hôm nay). */
export const STATS_DEFAULT_DAYS = 7;

/**
 * Dữ liệu thử nghiệm (mặc định KHÔNG tính vào thống kê): request khi api chạy provider `mock`,
 * và request có x-user-id bắt đầu bằng một trong các tiền tố dưới đây (smoke test, eval, e2e).
 * Người dùng thật không được có id bắt đầu bằng các tiền tố này.
 */
export const TEST_USER_ID_PREFIXES = ['smoke-', 'eval-', 'e2e-'] as const;
export const isTestUserId = (userId: string): boolean =>
  TEST_USER_ID_PREFIXES.some((prefix) => userId.startsWith(prefix));

const isRealDay = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const StatsDaySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD.')
  .refine(isRealDay, 'Ngày không tồn tại.')
  .meta({ description: 'Ngày (giờ Việt Nam), dạng YYYY-MM-DD.', example: '2026-12-01' });

export const AdminStatsQuerySchema = z
  .object({
    from: StatsDaySchema.optional().meta({ description: 'Từ ngày (tính cả ngày này).' }),
    to: StatsDaySchema.optional().meta({ description: 'Đến ngày (tính cả ngày này).' }),
    feature: z.enum(AI_FEATURES).optional().meta({ description: 'Chỉ xem một tính năng.' }),
    includeTest: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => value === 'true')
      .meta({
        description:
          'true: gồm cả dữ liệu thử nghiệm (provider mock; x-user-id bắt đầu bằng smoke-, eval-, e2e-). Mặc định false.',
      }),
  })
  .meta({ id: 'AdminStatsQuery' });
export type AdminStatsQuery = z.output<typeof AdminStatsQuerySchema>;

const Count = z.number().int().min(0);
/** Tỉ lệ 0–1; null khi chưa có dữ liệu để tính (mẫu số bằng 0). */
const Rate = z.number().min(0).max(1).nullable();
const Ms = z.number().int().min(0).nullable();
/** Chi phí ƯỚC TÍNH (USD) theo bảng giá trong config của api; giá thật có thể khác. */
const Usd = z.number().min(0);

export const FeedbackStatsSchema = z.object({
  total: Count.meta({ description: 'Số lần người dùng bấm Dùng hoặc Bỏ qua.' }),
  accepted: Count.meta({ description: 'Số lần bấm Dùng (accepted = true).' }),
  acceptRate: Rate.meta({ description: 'accepted / total.' }),
});

const UsageStats = {
  requests: Count.meta({ description: 'Số request (mọi trạng thái).' }),
  users: Count.meta({ description: 'Số x-user-id khác nhau.' }),
  success: Count.meta({ description: 'Gọi model thành công.' }),
  cacheHits: Count.meta({ description: 'Trả từ cache, không gọi model.' }),
  errors: Count.meta({ description: 'Request lỗi (mọi error_code trừ RATE_LIMITED).' }),
  rateLimited: Count.meta({ description: 'Bị chặn vì hết lượt trong ngày.' }),
  modelCalls: Count.meta({ description: 'Request đã gọi model (thành công hoặc lỗi, có model).' }),
  fallbacks: Count.meta({ description: 'Request đã tự chuyển sang model dự phòng.' }),
  errorRate: Rate.meta({ description: 'errors / requests.' }),
  fallbackRate: Rate.meta({ description: 'fallbacks / modelCalls.' }),
  latencyP50Ms: Ms.meta({ description: 'Trung vị thời gian xử lý của request thành công (ms).' }),
  latencyP95Ms: Ms.meta({ description: 'p95 thời gian xử lý của request thành công (ms).' }),
  inputTokens: Count,
  outputTokens: Count,
  estimatedCostUsd: Usd.meta({
    description: 'Chi phí ước tính (chỉ tính các model có trong bảng giá).',
  }),
  feedback: FeedbackStatsSchema,
};

export const FeatureStatsSchema = z.object({ feature: z.enum(AI_FEATURES), ...UsageStats });
export type FeatureStats = z.output<typeof FeatureStatsSchema>;

export const AdminStatsResponseSchema = z
  .object({
    range: z.object({
      from: StatsDaySchema,
      to: StatsDaySchema,
      feature: z.enum(AI_FEATURES).nullable(),
      timeZone: z.literal(STATS_TIME_ZONE),
    }),
    testData: z.object({
      included: z.boolean().meta({ description: 'Số liệu có gồm dữ liệu thử nghiệm không.' }),
      requests: Count.meta({
        description: 'Số request thử nghiệm trong khoảng ngày (và tính năng) đang xem.',
      }),
    }),
    totals: z.object(UsageStats),
    daily: z
      .array(
        z.object({
          day: StatsDaySchema,
          requests: Count,
          users: Count.meta({ description: 'Số x-user-id khác nhau trong ngày.' }),
          byFeature: z.partialRecord(z.enum(AI_FEATURES), Count),
        }),
      )
      .meta({ description: 'Mọi ngày trong khoảng, kể cả ngày không có request (0).' }),
    features: z.array(FeatureStatsSchema).meta({ description: 'Chỉ các tính năng có request.' }),
    errors: z.array(
      z.object({
        code: z.string(),
        count: Count,
        share: Rate.meta({ description: 'count / tổng số request.' }),
      }),
    ),
    models: z.array(
      z.object({
        model: z.string(),
        requests: Count,
        inputTokens: Count,
        outputTokens: Count,
        estimatedCostUsd: Usd.nullable().meta({
          description: 'null: model chưa có trong bảng giá.',
        }),
      }),
    ),
    skillsCache: z.object({
      hits: Count,
      misses: Count.meta({ description: 'Gọi model thành công (không trúng cache).' }),
      hitRate: Rate.meta({ description: 'hits / (hits + misses).' }),
    }),
    cost: z.object({
      currency: z.literal('USD'),
      estimatedUsd: Usd,
      unpricedModels: z.array(z.string()).meta({ description: 'Model chưa có giá: không tính.' }),
      pricesCheckedAt: StatsDaySchema.meta({ description: 'Ngày đối chiếu bảng giá lần cuối.' }),
      note: z.string(),
    }),
  })
  .meta({ id: 'AdminStatsResponse' });
export type AdminStatsResponse = z.output<typeof AdminStatsResponseSchema>;
