import { randomUUID } from 'node:crypto';
import { SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../../src/db/client.js';
import {
  cvAiCache,
  cvAiFeedback,
  cvAiRequests,
  cvAiUsageDaily,
  cvDrafts,
} from '../../src/db/schema.js';
import { pruneDatabase } from '../../src/services/prune.js';
import { buildAdminStats, createPgStatsStore } from '../../src/services/stats.js';
import type { AiRequestRow } from '../../src/services/stores.js';
import { openTestDatabase, resetTables } from '../helpers/test-db.js';

/*
 * Truy vấn thống kê (/admin/cv-ai/stats) và dọn dữ liệu quá hạn (npm run db:prune)
 * chạy trên Postgres thật (DATABASE_URL_TEST).
 */

let database: Database;

beforeAll(async () => {
  database = await openTestDatabase();
});
beforeEach(() => resetTables(database));
afterAll(() => database?.close());

type RequestInsert = AiRequestRow & { createdAt: Date };

const request = (overrides: Partial<RequestInsert> = {}): RequestInsert => ({
  id: randomUUID(),
  userId: 'u1',
  feature: 'skills',
  provider: 'google',
  model: 'gemini-3.5-flash-lite',
  fallbackFrom: null,
  promptVersion: 'v1',
  inputTokens: 1000,
  outputTokens: 200,
  latencyMs: 1000,
  status: 'success',
  errorCode: null,
  isTest: false,
  createdAt: new Date('2026-12-02T03:00:00Z'),
  ...overrides,
});

describe('thống kê trên Postgres', () => {
  /** Giờ Việt Nam = UTC+7. */
  const vn = (local: string) => new Date(`${local}+07:00`);

  async function seed() {
    const ids = {
      skills: randomUUID(),
      review: randomUUID(),
      reviewOther: randomUUID(),
      test: randomUUID(),
    };
    await database.db.insert(cvAiRequests).values([
      // 01/12 (giờ VN): 23:30 giờ VN là 16:30 UTC cùng ngày → vẫn tính ngày 01/12
      request({ id: ids.skills, createdAt: vn('2026-12-01T23:30:00'), latencyMs: 100 }),
      request({ userId: 'u2', createdAt: vn('2026-12-01T08:00:00'), latencyMs: 200 }),
      request({
        status: 'cache_hit',
        model: 'gemini-3.5-flash-lite',
        inputTokens: null,
        outputTokens: null,
        latencyMs: 5,
        createdAt: vn('2026-12-01T09:00:00'),
      }),
      // 02/12 00:10 giờ VN (17:10 UTC ngày 01/12) → ngày 02/12
      request({
        id: ids.review,
        feature: 'review',
        userId: 'u2',
        latencyMs: 10_000,
        fallbackFrom: 'gemini-main',
        inputTokens: 2000,
        outputTokens: 500,
        createdAt: vn('2026-12-02T00:10:00'),
      }),
      request({
        id: ids.reviewOther,
        feature: 'review',
        userId: 'u3',
        latencyMs: 20_000,
        createdAt: vn('2026-12-02T10:00:00'),
      }),
      request({
        feature: 'review',
        status: 'error',
        errorCode: 'AI_TIMEOUT',
        inputTokens: null,
        outputTokens: null,
        latencyMs: 35_000,
        createdAt: vn('2026-12-02T11:00:00'),
      }),
      request({
        status: 'error',
        errorCode: 'VALIDATION_ERROR',
        model: null,
        provider: null,
        inputTokens: null,
        outputTokens: null,
        createdAt: vn('2026-12-02T12:00:00'),
      }),
      request({
        status: 'rate_limited',
        errorCode: 'RATE_LIMITED',
        model: null,
        inputTokens: null,
        outputTokens: null,
        createdAt: vn('2026-12-02T13:00:00'),
      }),
      // Dữ liệu thử nghiệm (provider mock, smoke test): mặc định không tính
      request({
        id: ids.test,
        userId: 'e2e-1',
        provider: 'mock',
        model: 'mock-fast',
        latencyMs: 1,
        isTest: true,
        createdAt: vn('2026-12-02T14:00:00'),
      }),
      request({
        userId: 'smoke-1',
        status: 'error',
        errorCode: 'AI_BUSY',
        isTest: true,
        createdAt: vn('2026-12-01T10:00:00'),
      }),
      // Ngoài khoảng (03/12 giờ VN) và trước khoảng (30/11)
      request({ createdAt: vn('2026-12-03T00:00:00') }),
      request({ createdAt: vn('2026-11-30T23:59:00') }),
    ]);
    await database.db.insert(cvAiFeedback).values([
      {
        requestId: ids.skills,
        userId: 'u1',
        accepted: true,
        item: 'Excel',
        createdAt: vn('2026-12-02T08:00:00'),
      },
      {
        requestId: ids.skills,
        userId: 'u1',
        accepted: false,
        item: 'Word',
        createdAt: vn('2026-12-02T08:00:00'),
      },
      {
        requestId: ids.review,
        userId: 'u2',
        accepted: true,
        item: 'review:skills',
        createdAt: vn('2026-12-02T09:00:00'),
      },
      {
        requestId: ids.reviewOther,
        userId: 'u3',
        accepted: false,
        item: 'review:basics.summary',
        createdAt: vn('2026-12-02T10:00:00'),
      },
      // Feedback của request thử nghiệm
      {
        requestId: ids.test,
        userId: 'e2e-1',
        accepted: true,
        item: 'MISA',
        createdAt: vn('2026-12-02T14:00:00'),
      },
      // Ngoài khoảng
      {
        requestId: ids.review,
        userId: 'u2',
        accepted: true,
        item: 'x',
        createdAt: vn('2026-12-03T09:00:00'),
      },
    ]);
  }

  it('đếm theo ngày giờ Việt Nam, theo tính năng, số người khác nhau, lỗi, cache, độ trễ, token', async () => {
    await seed();
    const store = createPgStatsStore(database.db);
    const range = { from: '2026-12-01', to: '2026-12-02', feature: null, includeTest: false };
    const stats = buildAdminStats(await store.query(range), range);

    expect(stats.totals).toMatchObject({
      requests: 8,
      users: 3,
      success: 4,
      cacheHits: 1,
      errors: 2,
      rateLimited: 1,
      // success 4 + lỗi AI_TIMEOUT (có model); VALIDATION_ERROR không có model
      modelCalls: 5,
      fallbacks: 1,
      errorRate: 2 / 8,
      fallbackRate: 1 / 5,
      inputTokens: 1000 + 1000 + 2000 + 1000,
      outputTokens: 200 + 200 + 500 + 200,
      // trung vị của 100, 200, 10000, 20000 (chỉ request thành công)
      latencyP50Ms: 5100,
      feedback: { total: 4, accepted: 2, acceptRate: 0.5 },
    });
    expect(stats.totals.latencyP95Ms).toBe(Math.round(10_000 + 0.85 * 10_000));
    expect(stats.daily).toEqual([
      { day: '2026-12-01', requests: 3, users: 2, byFeature: { skills: 3 } },
      { day: '2026-12-02', requests: 5, users: 3, byFeature: { review: 3, skills: 2 } },
    ]);
    expect(stats.errors).toEqual([
      { code: 'AI_TIMEOUT', count: 1, share: 1 / 8 },
      { code: 'VALIDATION_ERROR', count: 1, share: 1 / 8 },
    ]);
    expect(stats.skillsCache).toEqual({ hits: 1, misses: 2, hitRate: 1 / 3 });
    const review = stats.features.find((f) => f.feature === 'review');
    expect(review).toMatchObject({
      requests: 3,
      users: 3,
      fallbacks: 1,
      feedback: { total: 2, accepted: 1, acceptRate: 0.5 },
    });
    expect(stats.models).toEqual([
      // 6 dòng có model (2 dòng không có model: lỗi validate, hết lượt)
      expect.objectContaining({ model: 'gemini-3.5-flash-lite', requests: 6 }),
    ]);
    expect(stats.cost.estimatedUsd).toBeGreaterThan(0);
    expect(stats.testData).toEqual({ included: false, requests: 2 });
  });

  it('gồm cả dữ liệu thử nghiệm khi includeTest: request, người dùng, lỗi, model, feedback', async () => {
    await seed();
    const store = createPgStatsStore(database.db);
    const range = { from: '2026-12-01', to: '2026-12-02', feature: null, includeTest: true };
    const stats = buildAdminStats(await store.query(range), range);
    expect(stats.testData).toEqual({ included: true, requests: 2 });
    expect(stats.totals).toMatchObject({
      requests: 10,
      users: 5,
      errors: 3,
      feedback: { total: 5, accepted: 3, acceptRate: 0.6 },
    });
    expect(stats.errors.map((e) => e.code)).toContain('AI_BUSY');
    expect(stats.models.map((m) => m.model)).toContain('mock-fast');
    expect(stats.daily.map((d) => d.requests)).toEqual([4, 6]);
  });

  it('lọc theo tính năng: mọi số liệu chỉ của tính năng đó', async () => {
    await seed();
    const store = createPgStatsStore(database.db);
    const range = {
      from: '2026-12-01',
      to: '2026-12-02',
      feature: 'review' as const,
      includeTest: false,
    };
    const stats = buildAdminStats(await store.query(range), range);
    expect(stats.features.map((f) => f.feature)).toEqual(['review']);
    expect(stats.totals).toMatchObject({ requests: 3, users: 3, errors: 1 });
    expect(stats.totals.feedback).toEqual({ total: 2, accepted: 1, acceptRate: 0.5 });
    expect(stats.daily.map((d) => d.requests)).toEqual([0, 3]);
    expect(stats.errors).toEqual([{ code: 'AI_TIMEOUT', count: 1, share: 1 / 3 }]);
    expect(stats.skillsCache.hitRate).toBeNull();
    // Hai request thử nghiệm đều là skills: không đếm khi lọc review
    expect(stats.testData.requests).toBe(0);
  });

  it('khoảng không có dữ liệu: số 0, tỉ lệ null', async () => {
    const store = createPgStatsStore(database.db);
    const range = { from: '2026-01-01', to: '2026-01-03', feature: null, includeTest: false };
    const stats = buildAdminStats(await store.query(range), range);
    expect(stats.totals).toMatchObject({ requests: 0, errorRate: null, latencyP50Ms: null });
    expect(stats.daily).toHaveLength(3);
    expect(stats.features).toEqual([]);
  });
});

describe('db:prune trên Postgres', () => {
  const NOW = new Date('2026-12-04T02:00:00Z'); // 09:00 giờ VN
  const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
  const OPTIONS = { logRetentionDays: 90, draftRetentionDays: 30, cacheTtlDays: 30, now: NOW };

  async function seed() {
    const oldId = randomUUID();
    const newId = randomUUID();
    await database.db
      .insert(cvAiRequests)
      .values([
        request({ id: oldId, createdAt: daysAgo(91) }),
        request({ id: newId, createdAt: daysAgo(89) }),
      ]);
    await database.db.insert(cvAiFeedback).values([
      // feedback mới nhưng của request cũ: bị xóa cùng request
      { requestId: oldId, userId: 'u1', accepted: true, item: 'a', createdAt: daysAgo(10) },
      { requestId: newId, userId: 'u1', accepted: true, item: 'b', createdAt: daysAgo(89) },
    ]);
    await database.db.insert(cvAiUsageDaily).values([
      { userId: 'u1', day: '2026-09-01', count: 3 },
      { userId: 'u1', day: '2026-12-04', count: 1 },
    ]);
    const draft = (updatedAt: Date) => ({
      userId: 'u1',
      title: 't',
      language: 'vi',
      template: 'modern',
      data: SAMPLE_CV_VI,
      createdAt: daysAgo(100),
      updatedAt,
    });
    await database.db.insert(cvDrafts).values([draft(daysAgo(31)), draft(daysAgo(29))]);
    const cache = (key: string, createdAt: Date) => ({
      key,
      feature: 'skills',
      params: {},
      result: { skills: [] },
      promptVersion: 'v1',
      createdAt,
    });
    await database.db
      .insert(cvAiCache)
      .values([cache('old', daysAgo(31)), cache('new', daysAgo(1))]);
  }

  const counts = async () => {
    const rows = await database.db.execute<Record<string, string>>(sql`
      select (select count(*) from cv_ai_requests) as requests,
        (select count(*) from cv_ai_feedback) as feedback,
        (select count(*) from cv_ai_usage_daily) as usage,
        (select count(*) from cv_drafts) as drafts,
        (select count(*) from cv_ai_cache) as cache`);
    return Object.fromEntries(Object.entries(rows.rows[0]!).map(([k, v]) => [k, Number(v)]));
  };

  it('--dry-run: chỉ đếm, không xóa gì', async () => {
    await seed();
    const result = await pruneDatabase(database.db, { ...OPTIONS, dryRun: true });
    expect(result).toMatchObject({ requests: 1, feedback: 1, usageDaily: 1, drafts: 1, cache: 1 });
    expect(await counts()).toEqual({ requests: 2, feedback: 2, usage: 2, drafts: 2, cache: 2 });
  });

  it('xóa đúng dữ liệu quá hạn, giữ dữ liệu còn hạn', async () => {
    await seed();
    const result = await pruneDatabase(database.db, OPTIONS);
    expect(result).toMatchObject({ requests: 1, feedback: 1, usageDaily: 1, drafts: 1, cache: 1 });
    expect(result.cutoffs.logs).toEqual(daysAgo(90));
    expect(await counts()).toEqual({ requests: 1, feedback: 1, usage: 1, drafts: 1, cache: 1 });
    const kept = await database.db.select({ key: cvAiCache.key }).from(cvAiCache);
    expect(kept).toEqual([{ key: 'new' }]);

    // Chạy lại: không còn gì để xóa
    expect(await pruneDatabase(database.db, OPTIONS)).toMatchObject({
      requests: 0,
      feedback: 0,
      usageDaily: 0,
      drafts: 0,
      cache: 0,
    });
  });

  it('thời gian giữ ngắn hơn thì xóa nhiều hơn', async () => {
    await seed();
    const result = await pruneDatabase(database.db, {
      ...OPTIONS,
      logRetentionDays: 7,
      draftRetentionDays: 1,
    });
    expect(result).toMatchObject({ requests: 2, feedback: 2, drafts: 2 });
  });
});
