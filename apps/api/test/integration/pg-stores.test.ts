import { randomUUID } from 'node:crypto';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../../src/db/client.js';
import { cvAiCache } from '../../src/db/schema.js';
import { createPgStores } from '../../src/services/pg-stores.js';
import type { AiRequestRow, Stores } from '../../src/services/stores.js';
import { openTestDatabase, resetTables } from '../helpers/test-db.js';

let database: Database;
let stores: Stores;

beforeAll(async () => {
  database = await openTestDatabase();
  stores = createPgStores(database.db);
});
beforeEach(() => resetTables(database));
afterAll(() => database?.close());

const requestRow = (overrides: Partial<AiRequestRow> = {}): AiRequestRow => ({
  id: randomUUID(),
  userId: 'u1',
  feature: 'skills',
  provider: 'google',
  model: 'gemini-3.5-flash-lite',
  fallbackFrom: null,
  promptVersion: 'v1',
  inputTokens: 100,
  outputTokens: 50,
  latencyMs: 800,
  status: 'success',
  errorCode: null,
  isTest: false,
  ...overrides,
});

describe('quota trên Postgres', () => {
  it('20 request đồng thời với limit 5: đúng 5 lượt được giữ, số đếm không vượt', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => stores.quota.reserve('u1', '2026-11-29', 5)),
    );
    const granted = results.filter((r): r is number => r !== null).sort((a, b) => a - b);
    expect(granted).toEqual([1, 2, 3, 4, 5]);
    expect(await stores.quota.current('u1', '2026-11-29')).toBe(5);
  });

  it('mỗi ngày và mỗi người dùng đếm riêng; hoàn lượt không xuống dưới 0; limit 0 chặn', async () => {
    expect(await stores.quota.reserve('u1', '2026-11-29', 1)).toBe(1);
    expect(await stores.quota.reserve('u1', '2026-11-29', 1)).toBeNull();
    expect(await stores.quota.reserve('u1', '2026-11-30', 1)).toBe(1);
    expect(await stores.quota.reserve('u2', '2026-11-29', 1)).toBe(1);
    await stores.quota.release('u1', '2026-11-29');
    await stores.quota.release('u1', '2026-11-29');
    expect(await stores.quota.current('u1', '2026-11-29')).toBe(0);
    expect(await stores.quota.reserve('u3', '2026-11-29', 0)).toBeNull();
  });
});

describe('cache trên Postgres', () => {
  const entry = {
    key: 'k'.repeat(64),
    feature: 'skills' as const,
    params: { industry: 'kế toán' },
    result: { professional: ['A'], tools: [], soft: [] },
    promptVersion: 'v1',
  };

  it('hit tăng hit_count; quá TTL thì coi như không có; ghi lại thì đặt lại hit_count', async () => {
    expect(await stores.cache.hit(entry.key, 30)).toBeNull();
    await stores.cache.set(entry);
    expect(await stores.cache.hit(entry.key, 30)).toEqual(entry.result);
    expect(await stores.cache.hit(entry.key, 30)).toEqual(entry.result);
    const hits = async () =>
      (await database.db.select().from(cvAiCache).where(eq(cvAiCache.key, entry.key)))[0]?.hitCount;
    expect(await hits()).toBe(2);

    await database.db
      .update(cvAiCache)
      .set({ createdAt: sql`now() - interval '31 days'` })
      .where(eq(cvAiCache.key, entry.key));
    expect(await stores.cache.hit(entry.key, 30)).toBeNull();

    await stores.cache.set({ ...entry, result: { professional: ['B'], tools: [], soft: [] } });
    expect(await hits()).toBe(0);
    expect(await stores.cache.hit(entry.key, 30)).toEqual({
      professional: ['B'],
      tools: [],
      soft: [],
    });
  });
});

describe('cv_ai_requests, cv_ai_feedback', () => {
  it('ghi dòng log, kiểm tra chủ sở hữu, ràng buộc status và khóa ngoại feedback', async () => {
    const row = requestRow();
    await stores.requestLog.insert(row);
    expect(await stores.requestLog.isOwnedBy(row.id, 'u1')).toBe(true);
    expect(await stores.requestLog.isOwnedBy(row.id, 'u2')).toBe(false);

    await expect(
      stores.requestLog.insert(requestRow({ status: 'unknown' as AiRequestRow['status'] })),
    ).rejects.toThrow();

    await stores.feedback.insert({ requestId: row.id, userId: 'u1', accepted: true, item: null });
    await expect(
      stores.feedback.insert({ requestId: randomUUID(), userId: 'u1', accepted: true, item: null }),
    ).rejects.toThrow();
  });
});

describe('cv_drafts', () => {
  it('CRUD theo người dùng', async () => {
    const created = await stores.drafts.create('u1', { title: 'Bản 1', cv: SAMPLE_CV_VI });
    expect(created.cv.basics.name).toBe(SAMPLE_CV_VI.basics.name);
    expect(await stores.drafts.count('u1')).toBe(1);
    expect(await stores.drafts.get('u2', created.id)).toBeNull();

    const updated = await stores.drafts.update('u1', created.id, {
      title: 'Bản 2',
      cv: SAMPLE_CV_EN,
    });
    expect(updated?.cv.language).toBe('en');
    expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
    expect(
      await stores.drafts.update('u2', created.id, { title: 'x', cv: SAMPLE_CV_VI }),
    ).toBeNull();

    expect((await stores.drafts.list('u1')).map((d) => d.title)).toEqual(['Bản 2']);
    expect(await stores.drafts.remove('u2', created.id)).toBe(false);
    expect(await stores.drafts.remove('u1', created.id)).toBe(true);
    expect(await stores.drafts.count('u1')).toBe(0);
  });
});
