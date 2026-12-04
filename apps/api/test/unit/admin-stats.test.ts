import {
  AdminStatsResponseSchema,
  ErrorResponseSchema,
  TEST_USER_ID_PREFIXES,
  isTestUserId,
} from '@cv-assist/cv-schema';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env.js';
import { estimateCostUsd } from '../../src/config/model-prices.js';
import {
  EMPTY_COUNTS,
  buildAdminStats,
  resolveStatsRange,
  type RawStats,
  type StatsRange,
  type StatsStore,
} from '../../src/services/stats.js';
import {
  TEST_API_KEY,
  TEST_ENV,
  createAiTestContext,
  createMemoryLogger,
  createTestApp,
  postJson,
  withServer,
} from '../helpers/app.js';
import { jsonResult, type DoGenerate } from '../helpers/mock-ai.js';

const ADMIN_KEY = 'test-admin-key-abcdefghijklmnopqrstuvwxyz';
/** 2026-12-04 09:00 giờ Việt Nam. */
const NOW = new Date('2026-12-04T02:00:00Z');

const RAW: RawStats = {
  totals: {
    ...EMPTY_COUNTS,
    requests: 20,
    users: 3,
    success: 12,
    cacheHits: 4,
    errors: 3,
    rateLimited: 1,
    modelCalls: 15,
    fallbacks: 3,
    inputTokens: 3_000_000,
    outputTokens: 400_000,
    latencyP50Ms: 1200,
    latencyP95Ms: 9000,
  },
  features: [
    {
      ...EMPTY_COUNTS,
      feature: 'review',
      requests: 6,
      users: 2,
      success: 5,
      errors: 1,
      modelCalls: 6,
      fallbacks: 3,
      inputTokens: 2_000_000,
      outputTokens: 200_000,
      latencyP50Ms: 9000,
      latencyP95Ms: 20000,
    },
    {
      ...EMPTY_COUNTS,
      feature: 'skills',
      requests: 14,
      users: 3,
      success: 7,
      cacheHits: 4,
      errors: 2,
      rateLimited: 1,
      modelCalls: 9,
      inputTokens: 1_000_000,
      outputTokens: 200_000,
      latencyP50Ms: 800,
      latencyP95Ms: 1500,
    },
  ],
  daily: [
    { day: '2026-12-02', feature: null, requests: 15, users: 3 },
    { day: '2026-12-02', feature: 'skills', requests: 10, users: 3 },
    { day: '2026-12-02', feature: 'review', requests: 5, users: 2 },
    { day: '2026-12-04', feature: null, requests: 5, users: 1 },
    { day: '2026-12-04', feature: 'skills', requests: 4, users: 1 },
    { day: '2026-12-04', feature: 'review', requests: 1, users: 1 },
  ],
  errors: [
    { code: 'AI_TIMEOUT', count: 1 },
    { code: 'VALIDATION_ERROR', count: 2 },
  ],
  models: [
    {
      feature: 'review',
      model: 'gemini-3.5-flash-lite',
      requests: 6,
      inputTokens: 2_000_000,
      outputTokens: 200_000,
    },
    {
      feature: 'skills',
      model: 'gemini-3.5-flash-lite',
      requests: 9,
      inputTokens: 800_000,
      outputTokens: 100_000,
    },
    {
      feature: 'skills',
      model: 'model-moi-chua-co-gia',
      requests: 2,
      inputTokens: 200_000,
      outputTokens: 100_000,
    },
  ],
  feedback: [
    { feature: 'skills', total: 10, accepted: 6 },
    { feature: 'review', total: 4, accepted: 1 },
  ],
  testRequests: 5,
};

const RANGE: StatsRange = {
  from: '2026-12-01',
  to: '2026-12-04',
  feature: null,
  includeTest: false,
};

describe('resolveStatsRange: khoảng ngày theo giờ Việt Nam', () => {
  it('mặc định 7 ngày gần nhất, tính cả hôm nay', () => {
    expect(resolveStatsRange({}, NOW)).toEqual({
      from: '2026-11-28',
      to: '2026-12-04',
      feature: null,
      includeTest: false,
    });
    // 23:30 ngày 03/12 giờ UTC đã là ngày 04/12 ở Việt Nam
    expect(resolveStatsRange({}, new Date('2026-12-03T23:30:00Z')).to).toBe('2026-12-04');
  });

  it('chỉ có "từ ngày" hoặc "đến ngày" thì lấy 7 ngày tính từ mốc đó', () => {
    expect(resolveStatsRange({ from: '2026-11-01' }, NOW)).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-07',
    });
    expect(resolveStatsRange({ to: '2026-11-07', feature: 'review' }, NOW)).toEqual({
      from: '2026-11-01',
      to: '2026-11-07',
      feature: 'review',
      includeTest: false,
    });
  });

  it('mặc định không gồm dữ liệu thử nghiệm; includeTest bật lên khi được yêu cầu', () => {
    expect(resolveStatsRange({ includeTest: true }, NOW).includeTest).toBe(true);
  });

  it('từ ngày sau đến ngày, hoặc quá 366 ngày → VALIDATION_ERROR', () => {
    expect(() => resolveStatsRange({ from: '2026-12-05', to: '2026-12-01' }, NOW)).toThrow(
      /phải trước hoặc bằng/,
    );
    expect(() => resolveStatsRange({ from: '2025-01-01', to: '2026-12-01' }, NOW)).toThrow(
      /tối đa 366 ngày/,
    );
    expect(resolveStatsRange({ from: '2025-12-04', to: '2026-12-04' }, NOW).from).toBe(
      '2025-12-04',
    );
  });
});

describe('buildAdminStats: tỉ lệ, chi phí ước tính, đủ các ngày', () => {
  const stats = AdminStatsResponseSchema.parse(buildAdminStats(RAW, RANGE));

  it('tỉ lệ lỗi, chuyển model, độ trễ; ngày không có request vẫn có dòng 0', () => {
    expect(stats.totals).toMatchObject({
      requests: 20,
      users: 3,
      errorRate: 3 / 20,
      fallbackRate: 3 / 15,
      latencyP50Ms: 1200,
      latencyP95Ms: 9000,
      rateLimited: 1,
    });
    expect(stats.daily).toEqual([
      { day: '2026-12-01', requests: 0, users: 0, byFeature: {} },
      { day: '2026-12-02', requests: 15, users: 3, byFeature: { skills: 10, review: 5 } },
      { day: '2026-12-03', requests: 0, users: 0, byFeature: {} },
      { day: '2026-12-04', requests: 5, users: 1, byFeature: { skills: 4, review: 1 } },
    ]);
    // Theo thứ tự tính năng cố định (skills trước review)
    expect(stats.features.map((f) => f.feature)).toEqual(['skills', 'review']);
    expect(stats.features[1]).toMatchObject({ feature: 'review', fallbackRate: 0.5 });
  });

  it('lỗi theo error_code (nhiều trước), tỉ lệ trên tổng số request', () => {
    expect(stats.errors).toEqual([
      { code: 'VALIDATION_ERROR', count: 2, share: 0.1 },
      { code: 'AI_TIMEOUT', count: 1, share: 0.05 },
    ]);
  });

  it('cache /skills: trúng / (trúng + gọi model thành công)', () => {
    expect(stats.skillsCache).toEqual({ hits: 4, misses: 7, hitRate: 4 / 11 });
  });

  it('ghi số request thử nghiệm và số liệu có gồm chúng hay không', () => {
    expect(stats.testData).toEqual({ included: false, requests: 5 });
    expect(buildAdminStats(RAW, { ...RANGE, includeTest: true }).testData.included).toBe(true);
  });

  it('tỉ lệ "Dùng" theo tính năng và tổng', () => {
    expect(stats.features.find((f) => f.feature === 'skills')?.feedback).toEqual({
      total: 10,
      accepted: 6,
      acceptRate: 0.6,
    });
    expect(stats.totals.feedback).toEqual({ total: 14, accepted: 7, acceptRate: 0.5 });
  });

  it('chi phí ước tính theo bảng giá; model chưa có giá không cộng vào và được liệt kê', () => {
    // gemini-3.5-flash-lite: 0,30 USD / 1 triệu token vào, 2,50 USD / 1 triệu token ra
    const review = 2 * 0.3 + 0.2 * 2.5;
    const skills = 0.8 * 0.3 + 0.1 * 2.5;
    expect(stats.features.find((f) => f.feature === 'review')?.estimatedCostUsd).toBeCloseTo(
      review,
      6,
    );
    expect(stats.features.find((f) => f.feature === 'skills')?.estimatedCostUsd).toBeCloseTo(
      skills,
      6,
    );
    expect(stats.cost.estimatedUsd).toBeCloseTo(review + skills, 6);
    expect(stats.cost.unpricedModels).toEqual(['model-moi-chua-co-gia']);
    expect(stats.cost.note).toMatch(/ước tính.*có thể thay đổi/);
    expect(stats.models).toEqual([
      {
        model: 'gemini-3.5-flash-lite',
        requests: 15,
        inputTokens: 2_800_000,
        outputTokens: 300_000,
        estimatedCostUsd: expect.closeTo(review + skills, 6),
      },
      {
        model: 'model-moi-chua-co-gia',
        requests: 2,
        inputTokens: 200_000,
        outputTokens: 100_000,
        estimatedCostUsd: null,
      },
    ]);
  });

  it('chưa có dữ liệu: tỉ lệ là null (không chia cho 0)', () => {
    const empty = buildAdminStats(
      {
        totals: EMPTY_COUNTS,
        features: [],
        daily: [],
        errors: [],
        models: [],
        feedback: [],
        testRequests: 0,
      },
      RANGE,
    );
    expect(empty.totals).toMatchObject({
      errorRate: null,
      fallbackRate: null,
      latencyP50Ms: null,
      estimatedCostUsd: 0,
      feedback: { total: 0, accepted: 0, acceptRate: null },
    });
    expect(empty.skillsCache.hitRate).toBeNull();
    expect(empty.daily).toHaveLength(4);
  });

  it('estimateCostUsd: model giả 0 đồng, model lạ null', () => {
    expect(estimateCostUsd('mock-main', 1e6, 1e6)).toBe(0);
    expect(estimateCostUsd('khong-co', 1e6, 1e6)).toBeNull();
    expect(estimateCostUsd('gemini-3.5-flash-lite', 1e6, 1e6)).toBeCloseTo(2.8, 6);
  });
});

describe('GET /admin/cv-ai/stats', () => {
  const stubStats = () => {
    const query = vi.fn<StatsStore['query']>(async () => RAW);
    return { query };
  };
  const app = (stats: StatsStore, adminKey: string | null = ADMIN_KEY) => {
    const { logger, lines } = createMemoryLogger();
    return {
      lines,
      app: createTestApp({
        env: { ...TEST_ENV, ...(adminKey ? { CV_ADMIN_KEY: adminKey } : {}) },
        logger,
        stats,
        now: () => NOW,
      }),
    };
  };

  it('đúng khóa quản trị → số liệu, không cache; truyền đúng khoảng ngày và tính năng', async () => {
    const stats = stubStats();
    await withServer(app(stats).app, async (baseUrl) => {
      const res = await fetch(
        `${baseUrl}/admin/cv-ai/stats?from=2026-12-01&to=2026-12-04&feature=review`,
        { headers: { 'x-admin-key': ADMIN_KEY } },
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      const body = AdminStatsResponseSchema.parse(await res.json());
      expect(body.range).toEqual({
        from: '2026-12-01',
        to: '2026-12-04',
        feature: 'review',
        timeZone: 'Asia/Ho_Chi_Minh',
      });
      expect(JSON.stringify(body)).not.toMatch(/user-|userId/);
    });
    expect(stats.query).toHaveBeenCalledWith({
      from: '2026-12-01',
      to: '2026-12-04',
      feature: 'review',
      includeTest: false,
    });
  });

  it('includeTest=true → truy vấn gồm cả dữ liệu thử nghiệm', async () => {
    const stats = stubStats();
    await withServer(app(stats).app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/admin/cv-ai/stats?includeTest=true`, {
        headers: { 'x-admin-key': ADMIN_KEY },
      });
      expect(res.status).toBe(200);
      const body = AdminStatsResponseSchema.parse(await res.json());
      expect(body.testData).toEqual({ included: true, requests: 5 });
    });
    expect(stats.query).toHaveBeenCalledWith(expect.objectContaining({ includeTest: true }));
  });

  it.each([
    ['thiếu khóa', {}],
    ['sai khóa', { 'x-admin-key': `${ADMIN_KEY}x` }],
    ['dùng khóa dịch vụ thay khóa quản trị', { 'x-api-key': TEST_API_KEY }],
    ['khóa dịch vụ ở header quản trị', { 'x-admin-key': TEST_API_KEY }],
  ])('%s → 401, không truy vấn', async (_label, headers) => {
    const stats = stubStats();
    await withServer(app(stats).app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/admin/cv-ai/stats`, { headers });
      expect(res.status).toBe(401);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('UNAUTHORIZED');
    });
    expect(stats.query).not.toHaveBeenCalled();
  });

  it('khóa quản trị không mở được /api/* hay /health', async () => {
    await withServer(app(stubStats()).app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`, { headers: { 'x-admin-key': ADMIN_KEY } });
      expect(res.status).toBe(401);
    });
  });

  it('chưa đặt CV_ADMIN_KEY → /admin/* trả 404', async () => {
    const stats = stubStats();
    await withServer(app(stats, null).app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/admin/cv-ai/stats`, {
        headers: { 'x-admin-key': ADMIN_KEY, 'x-api-key': TEST_API_KEY },
      });
      expect(res.status).toBe(404);
    });
    expect(stats.query).not.toHaveBeenCalled();
  });

  it.each([
    ['ngày sai định dạng', 'from=01-12-2026'],
    ['ngày không tồn tại', 'from=2026-02-30'],
    ['tính năng lạ', 'feature=khong-co'],
    ['từ ngày sau đến ngày', 'from=2026-12-05&to=2026-12-01'],
    ['includeTest không phải true/false', 'includeTest=1'],
  ])('%s → 400 VALIDATION_ERROR', async (_label, query) => {
    const stats = stubStats();
    await withServer(app(stats).app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/admin/cv-ai/stats?${query}`, {
        headers: { 'x-admin-key': ADMIN_KEY },
      });
      expect(res.status).toBe(400);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('VALIDATION_ERROR');
    });
    expect(stats.query).not.toHaveBeenCalled();
  });

  it('log không có khóa quản trị', async () => {
    const { app: server, lines } = app(stubStats());
    await withServer(server, async (baseUrl) => {
      await fetch(`${baseUrl}/admin/cv-ai/stats`, { headers: { 'x-admin-key': ADMIN_KEY } });
      await fetch(`${baseUrl}/admin/cv-ai/stats`, { headers: { 'x-admin-key': 'sai' } });
    });
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('\n')).not.toContain(ADMIN_KEY);
  });
});

describe('parseEnv: khóa quản trị và thời gian giữ dữ liệu', () => {
  const BASE = {
    NODE_ENV: 'development',
    DATABASE_URL: 'postgres://u:p@localhost:5433/db',
    CV_AI_SERVICE_API_KEY: 'k'.repeat(32),
    CV_AI_ENABLED: 'false',
  };

  it('mặc định: giữ log 90 ngày, bản nháp 30 ngày; chưa có khóa quản trị', () => {
    const env = parseEnv(BASE);
    expect(env.CV_AI_LOG_RETENTION_DAYS).toBe(90);
    expect(env.CV_DRAFT_RETENTION_DAYS).toBe(30);
    expect(env.CV_ADMIN_KEY).toBeUndefined();
  });

  it('khóa quản trị phải đủ dài và khác khóa dịch vụ (không in giá trị khóa)', () => {
    expect(() => parseEnv({ ...BASE, CV_ADMIN_KEY: 'ngan' })).toThrow(/CV_ADMIN_KEY: Phải dài/);
    let message = '';
    try {
      parseEnv({ ...BASE, CV_ADMIN_KEY: 'k'.repeat(32) });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/CV_ADMIN_KEY: Phải khác CV_AI_SERVICE_API_KEY/);
    expect(message).not.toContain('k'.repeat(32));
    expect(parseEnv({ ...BASE, CV_ADMIN_KEY: 'a'.repeat(32) }).CV_ADMIN_KEY).toBe('a'.repeat(32));
  });

  it('số ngày giữ phải là số nguyên dương', () => {
    expect(() => parseEnv({ ...BASE, CV_AI_LOG_RETENTION_DAYS: '0' })).toThrow(
      /CV_AI_LOG_RETENTION_DAYS/,
    );
    expect(parseEnv({ ...BASE, CV_DRAFT_RETENTION_DAYS: '7' }).CV_DRAFT_RETENTION_DAYS).toBe(7);
  });
});

describe('dữ liệu thử nghiệm: cột is_test ghi lúc insert', () => {
  const SKILLS = {
    industry: 'Kế toán – Kiểm toán',
    specialization: 'Kế toán tổng hợp',
    yearsOfExperience: 3,
    language: 'vi',
    existingSkills: [],
  };
  const skillsModel = () =>
    vi.fn<DoGenerate>(async () =>
      jsonResult({ professional: ['Lập báo cáo tài chính'], tools: ['MISA'], soft: ['Cẩn thận'] }),
    );

  it('isTestUserId: chỉ các tiền tố smoke-, eval-, e2e-', () => {
    expect(TEST_USER_ID_PREFIXES).toEqual(['smoke-', 'eval-', 'e2e-']);
    expect(isTestUserId('smoke-1764000000')).toBe(true);
    expect(isTestUserId('eval-1')).toBe(true);
    expect(isTestUserId('e2e-0b0c3c5e-1111-4222-8333-944445555666')).toBe(true);
    expect(isTestUserId('user-123')).toBe(false);
    expect(isTestUserId('0b0c3c5e-1111-4222-8333-944445555666')).toBe(false);
    expect(isTestUserId('my-e2e-user')).toBe(false);
  });

  it('provider thật: người dùng thường là dữ liệu thật; smoke-/eval-/e2e- là thử nghiệm (cả trúng cache, lỗi validate)', async () => {
    const { app, stores } = createAiTestContext({ doGenerate: { fast: skillsModel() } });
    await withServer(app, async (baseUrl) => {
      expect((await postJson(baseUrl, '/api/cv-ai/skills', SKILLS)).status).toBe(200);
      const cached = await postJson(baseUrl, '/api/cv-ai/skills', SKILLS, {
        'x-user-id': 'e2e-0b0c3c5e-1111-4222-8333-944445555666',
      });
      expect(cached.status).toBe(200);
      const invalid = await postJson(
        baseUrl,
        '/api/cv-ai/skills',
        { ...SKILLS, yearsOfExperience: -1 },
        { 'x-user-id': 'smoke-1764000000' },
      );
      expect(invalid.status).toBe(400);
    });
    expect(stores.data.requests.map((r) => [r.status, r.isTest])).toEqual([
      ['success', false],
      ['cache_hit', true],
      ['error', true],
    ]);
  });

  it('CV_AI_PROVIDER=mock: mọi request là thử nghiệm, kể cả hết lượt và lỗi validate (chưa có provider)', async () => {
    const { app, stores } = createAiTestContext({
      doGenerate: { fast: skillsModel() },
      limit: 1,
      env: { CV_AI_PROVIDER: 'mock' },
    });
    await withServer(app, async (baseUrl) => {
      expect((await postJson(baseUrl, '/api/cv-ai/skills', SKILLS)).status).toBe(200);
      const limited = await postJson(baseUrl, '/api/cv-ai/skills', {
        ...SKILLS,
        specialization: 'Kế toán thuế',
      });
      expect(limited.status).toBe(429);
      const invalid = await postJson(baseUrl, '/api/cv-ai/skills', { language: 'xx' });
      expect(invalid.status).toBe(400);
    });
    expect(stores.data.requests.map((r) => [r.status, r.provider, r.isTest])).toEqual([
      ['success', 'google', true],
      ['rate_limited', 'google', true],
      ['error', null, true],
    ]);
  });
});
