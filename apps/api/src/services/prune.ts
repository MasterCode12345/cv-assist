import { sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { addDays, vnDate } from '../lib/time.js';

/*
 * Xóa dữ liệu quá hạn giữ (`npm run db:prune`, nên chạy mỗi ngày, xem README):
 * - cv_ai_requests, cv_ai_feedback: cũ hơn CV_AI_LOG_RETENTION_DAYS (mặc định 90) ngày;
 *   feedback của request bị xóa cũng bị xóa theo;
 * - cv_ai_usage_daily (bộ đếm lượt theo người dùng và ngày): cùng hạn với log;
 * - cv_drafts (bản nháp của bản demo, CÓ nội dung CV): không sửa trong CV_DRAFT_RETENTION_DAYS
 *   (mặc định 30) ngày;
 * - cv_ai_cache: đã hết hạn CV_AI_CACHE_TTL_DAYS (không còn dùng được).
 */

export interface PruneOptions {
  logRetentionDays: number;
  draftRetentionDays: number;
  cacheTtlDays: number;
  now?: Date;
  /** Chỉ đếm, không xóa. */
  dryRun?: boolean;
}

export interface PruneResult {
  requests: number;
  feedback: number;
  usageDaily: number;
  drafts: number;
  cache: number;
  /** Mốc thời gian: dữ liệu TRƯỚC mốc này bị xóa. */
  cutoffs: { logs: Date; drafts: Date; cache: Date };
}

const DAY_MS = 86_400_000;

export async function pruneDatabase(
  db: Database['db'],
  options: PruneOptions,
): Promise<PruneResult> {
  const now = options.now ?? new Date();
  const logs = new Date(now.getTime() - options.logRetentionDays * DAY_MS);
  const drafts = new Date(now.getTime() - options.draftRetentionDays * DAY_MS);
  const cache = new Date(now.getTime() - options.cacheTtlDays * DAY_MS);
  // Bộ đếm lượt theo NGÀY (giờ Việt Nam): giữ trọn những ngày còn trong hạn log
  const usageDay = addDays(vnDate(logs), 1);

  const oldFeedback = sql`cv_ai_feedback where created_at < ${logs}
    or request_id in (select id from cv_ai_requests where created_at < ${logs})`;
  const targets = {
    // feedback trước request (khóa ngoại); đếm cả feedback mới của request cũ
    feedback: oldFeedback,
    requests: sql`cv_ai_requests where created_at < ${logs}`,
    usageDaily: sql`cv_ai_usage_daily where day < ${usageDay}`,
    drafts: sql`cv_drafts where updated_at < ${drafts}`,
    cache: sql`cv_ai_cache where created_at < ${cache}`,
  } as const;

  const counts = await db.transaction(async (tx) => {
    const result = {} as Record<keyof typeof targets, number>;
    for (const [name, target] of Object.entries(targets) as Array<
      [keyof typeof targets, (typeof targets)[keyof typeof targets]]
    >) {
      const query = options.dryRun
        ? sql`select count(*) as n from ${target}`
        : sql`with deleted as (delete from ${target} returning 1) select count(*) as n from deleted`;
      const rows = (await tx.execute<{ n: string }>(query)).rows;
      result[name] = Number(rows[0]?.n ?? 0);
    }
    return result;
  });

  return { ...counts, cutoffs: { logs, drafts, cache } };
}
