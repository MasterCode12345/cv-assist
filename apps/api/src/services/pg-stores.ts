import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { cvAiCache, cvAiFeedback, cvAiRequests, cvAiUsageDaily, cvDrafts } from '../db/schema.js';
import type { StoredDraft, Stores } from './stores.js';

type Db = Database['db'];

const toDraft = (row: typeof cvDrafts.$inferSelect): StoredDraft => ({
  id: row.id,
  title: row.title,
  cv: row.data,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

/** Lớp lưu trữ trên Postgres (Drizzle). */
export function createPgStores(db: Db): Stores {
  return {
    requestLog: {
      async insert(row) {
        await db.insert(cvAiRequests).values(row);
      },
      async isOwnedBy(requestId, userId) {
        const rows = await db
          .select({ id: cvAiRequests.id })
          .from(cvAiRequests)
          .where(and(eq(cvAiRequests.id, requestId), eq(cvAiRequests.userId, userId)))
          .limit(1);
        return rows.length > 0;
      },
    },

    quota: {
      async reserve(userId, day, limit) {
        if (limit <= 0) return null;
        // INSERT … ON CONFLICT DO UPDATE … WHERE count < limit: một câu lệnh nguyên tử,
        // nhiều request đồng thời không thể đẩy số đếm vượt limit.
        const rows = await db
          .insert(cvAiUsageDaily)
          .values({ userId, day, count: 1 })
          .onConflictDoUpdate({
            target: [cvAiUsageDaily.userId, cvAiUsageDaily.day],
            set: { count: sql`${cvAiUsageDaily.count} + 1` },
            setWhere: sql`${cvAiUsageDaily.count} < ${limit}`,
          })
          .returning({ count: cvAiUsageDaily.count });
        return rows[0]?.count ?? null;
      },
      async release(userId, day) {
        await db
          .update(cvAiUsageDaily)
          .set({ count: sql`greatest(${cvAiUsageDaily.count} - 1, 0)` })
          .where(and(eq(cvAiUsageDaily.userId, userId), eq(cvAiUsageDaily.day, day)));
      },
      async current(userId, day) {
        const rows = await db
          .select({ count: cvAiUsageDaily.count })
          .from(cvAiUsageDaily)
          .where(and(eq(cvAiUsageDaily.userId, userId), eq(cvAiUsageDaily.day, day)))
          .limit(1);
        return rows[0]?.count ?? 0;
      },
    },

    cache: {
      async hit(key, maxAgeDays) {
        // Đọc và tăng hit_count trong cùng một câu lệnh
        const rows = await db
          .update(cvAiCache)
          .set({ hitCount: sql`${cvAiCache.hitCount} + 1` })
          .where(
            and(
              eq(cvAiCache.key, key),
              sql`${cvAiCache.createdAt} > now() - make_interval(days => ${maxAgeDays})`,
            ),
          )
          .returning({ result: cvAiCache.result });
        return rows[0]?.result ?? null;
      },
      async set(entry) {
        await db
          .insert(cvAiCache)
          .values({ ...entry, hitCount: 0 })
          .onConflictDoUpdate({
            target: cvAiCache.key,
            set: {
              params: entry.params,
              result: entry.result,
              promptVersion: entry.promptVersion,
              hitCount: 0,
              createdAt: sql`now()`,
            },
          });
      },
    },

    feedback: {
      async insert(row) {
        await db.insert(cvAiFeedback).values(row);
      },
    },

    drafts: {
      async list(userId) {
        const rows = await db
          .select()
          .from(cvDrafts)
          .where(eq(cvDrafts.userId, userId))
          .orderBy(desc(cvDrafts.updatedAt))
          .limit(100);
        return rows.map(toDraft);
      },
      async get(userId, id) {
        const rows = await db
          .select()
          .from(cvDrafts)
          .where(and(eq(cvDrafts.id, id), eq(cvDrafts.userId, userId)))
          .limit(1);
        return rows[0] ? toDraft(rows[0]) : null;
      },
      async count(userId) {
        const rows = await db
          .select({ value: count() })
          .from(cvDrafts)
          .where(eq(cvDrafts.userId, userId));
        return rows[0]?.value ?? 0;
      },
      async create(userId, input) {
        const rows = await db
          .insert(cvDrafts)
          .values({
            userId,
            title: input.title,
            language: input.cv.language,
            template: input.cv.template,
            data: input.cv,
          })
          .returning();
        const row = rows[0];
        if (!row) throw new Error('Không tạo được bản nháp.');
        return toDraft(row);
      },
      async update(userId, id, input) {
        const rows = await db
          .update(cvDrafts)
          .set({
            title: input.title,
            language: input.cv.language,
            template: input.cv.template,
            data: input.cv,
            updatedAt: sql`now()`,
          })
          .where(and(eq(cvDrafts.id, id), eq(cvDrafts.userId, userId)))
          .returning();
        return rows[0] ? toDraft(rows[0]) : null;
      },
      async remove(userId, id) {
        const rows = await db
          .delete(cvDrafts)
          .where(and(eq(cvDrafts.id, id), eq(cvDrafts.userId, userId)))
          .returning({ id: cvDrafts.id });
        return rows.length > 0;
      },
    },
  };
}
