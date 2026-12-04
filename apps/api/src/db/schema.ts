import type { Cv } from '@cv-assist/cv-schema';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/*
 * Schema Drizzle của cv-assist (xem docs/cv-assist/PLAN.md §4.12).
 * Đổi schema: sửa file này → `npm run db:generate` → xem lại file SQL trong drizzle/ → `npm run db:migrate`.
 */

export const AI_REQUEST_STATUSES = ['success', 'cache_hit', 'error', 'rate_limited'] as const;
export type AiRequestStatus = (typeof AI_REQUEST_STATUSES)[number];

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** Một dòng cho mỗi request tới endpoint AI. KHÔNG có cột nội dung CV. */
export const cvAiRequests = pgTable(
  'cv_ai_requests',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id').notNull(),
    feature: text('feature').notNull(),
    provider: text('provider'),
    /** Model THỰC SỰ đã dùng (model fast nếu đã tự chuyển). */
    model: text('model'),
    /** Model ban đầu nếu request đã tự chuyển sang model khác; null nếu không chuyển. */
    fallbackFrom: text('fallback_from'),
    promptVersion: text('prompt_version').notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    latencyMs: integer('latency_ms'),
    status: text('status').$type<AiRequestStatus>().notNull(),
    errorCode: text('error_code'),
    /**
     * Dữ liệu thử nghiệm (provider mock; x-user-id smoke-/eval-/e2e-): mặc định không tính vào
     * thống kê. Ghi lúc insert vì request hết lượt hay lỗi validate chưa có provider/model.
     */
    isTest: boolean('is_test').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('cv_ai_requests_user_created_idx').on(t.userId, t.createdAt),
    index('cv_ai_requests_feature_created_idx').on(t.feature, t.createdAt),
    check(
      'cv_ai_requests_status_check',
      sql`${t.status} in ('success', 'cache_hit', 'error', 'rate_limited')`,
    ),
  ],
);

/** Cache kết quả AI theo khóa băm của tham số (không chứa thông tin cá nhân). */
export const cvAiCache = pgTable(
  'cv_ai_cache',
  {
    key: text('key').primaryKey(),
    feature: text('feature').notNull(),
    params: jsonb('params').notNull(),
    result: jsonb('result').notNull(),
    promptVersion: text('prompt_version').notNull(),
    hitCount: integer('hit_count').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('cv_ai_cache_feature_created_idx').on(t.feature, t.createdAt)],
);

/** Người dùng bấm Dùng (accepted = true) hay Bỏ một gợi ý. */
export const cvAiFeedback = pgTable(
  'cv_ai_feedback',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => cvAiRequests.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    accepted: boolean('accepted').notNull(),
    item: text('item'),
    createdAt: createdAt(),
  },
  (t) => [index('cv_ai_feedback_request_idx').on(t.requestId)],
);

/** Bộ đếm lượt AI theo người dùng và ngày (giờ Việt Nam); tăng bằng một câu lệnh nguyên tử. */
export const cvAiUsageDaily = pgTable(
  'cv_ai_usage_daily',
  {
    userId: text('user_id').notNull(),
    day: date('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check('cv_ai_usage_daily_count_check', sql`${t.count} >= 0`),
  ],
);

/** Bản nháp CV cho bản demo. Bảng này CÓ chứa nội dung CV. */
export const cvDrafts = pgTable(
  'cv_drafts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    title: text('title').notNull().default(''),
    language: text('language').notNull(),
    template: text('template').notNull(),
    data: jsonb('data').$type<Cv>().notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('cv_drafts_user_updated_idx').on(t.userId, t.updatedAt)],
);
