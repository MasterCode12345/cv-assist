import { ErrorResponseSchema, SkillsResponseSchema } from '@cv-assist/cv-schema';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '../../src/db/client.js';
import { cvAiCache, cvAiRequests, cvAiUsageDaily } from '../../src/db/schema.js';
import { createPgStores } from '../../src/services/pg-stores.js';
import { createAiTestContext, postJson, withServer } from '../helpers/app.js';
import { jsonResult, providerError, type DoGenerate } from '../helpers/mock-ai.js';
import { openTestDatabase, resetTables } from '../helpers/test-db.js';

/*
 * Luồng HTTP đầy đủ trên Postgres thật, model giả (không gọi mạng).
 * Kiểm tra các điều kiện xong Phase 1: cache, 429 đồng thời, mỗi request một dòng log, không lưu nội dung.
 */

let database: Database;

beforeAll(async () => {
  database = await openTestDatabase();
});
beforeEach(() => resetTables(database));
afterAll(() => database?.close());

const SKILLS = {
  industry: 'Marketing – Truyền thông',
  specialization: 'Content Marketing',
  yearsOfExperience: 1,
  language: 'vi',
  existingSkills: [],
};
const SECRET_TEXT =
  'Nguyễn Văn Giả, email giả.mạo@example.com, SĐT 0900 000 999, làm content 2 năm.';

const skillsModel = () =>
  vi.fn<DoGenerate>(async () =>
    jsonResult(
      { professional: ['Viết nội dung chuẩn SEO'], tools: ['Canva'], soft: ['Sáng tạo'] },
      { input: 180, output: 70 },
    ),
  );

const allRequests = () => database.db.select().from(cvAiRequests);

describe('tích hợp: /api/cv-ai trên Postgres', () => {
  it('/skills: lần hai lấy từ cache, hit_count tăng, mỗi request đúng một dòng log', async () => {
    const fast = skillsModel();
    const { app } = createAiTestContext({
      stores: createPgStores(database.db),
      doGenerate: { fast },
    });
    await withServer(app, async (baseUrl) => {
      const first = SkillsResponseSchema.parse(
        await (await postJson(baseUrl, '/api/cv-ai/skills', SKILLS)).json(),
      );
      const second = SkillsResponseSchema.parse(
        await (await postJson(baseUrl, '/api/cv-ai/skills', SKILLS)).json(),
      );
      expect(first.cached).toBe(false);
      expect(second.cached).toBe(true);
      expect(second.professional).toEqual(first.professional);
    });
    expect(fast).toHaveBeenCalledTimes(1);

    const [cache] = await database.db.select().from(cvAiCache);
    expect(cache?.hitCount).toBe(1);
    const rows = await allRequests();
    expect(rows.map((r) => r.status).sort()).toEqual(['cache_hit', 'success']);
    expect(rows.find((r) => r.status === 'success')).toMatchObject({
      inputTokens: 180,
      outputTokens: 70,
      model: 'gemini-3.5-flash-lite',
    });
    // trúng cache không trừ lượt
    const [usage] = await database.db.select().from(cvAiUsageDaily);
    expect(usage?.count).toBe(1);
  });

  it('10 request đồng thời với hạn mức 3: đúng 3 thành công, 7 nhận 429 tiếng Việt, số đếm = 3', async () => {
    const fast = vi.fn<DoGenerate>(async () => jsonResult({ text: 'Đã sửa.' }));
    const { app } = createAiTestContext({
      stores: createPgStores(database.db),
      doGenerate: { fast },
      limit: 3,
    });
    const responses = await withServer(app, (baseUrl) =>
      Promise.all(
        Array.from({ length: 10 }, () =>
          postJson(baseUrl, '/api/cv-ai/improve-text', {
            text: SECRET_TEXT,
            action: 'fix',
            language: 'vi',
          }).then(async (res) => ({ status: res.status, body: await res.json() })),
        ),
      ),
    );
    const ok = responses.filter((r) => r.status === 200);
    const limited = responses.filter((r) => r.status === 429);
    expect(ok).toHaveLength(3);
    expect(limited).toHaveLength(7);
    for (const { body } of limited) {
      expect(ErrorResponseSchema.parse(body).error.message).toBe(
        'Bạn đã dùng hết 3 lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00.',
      );
    }
    expect(fast).toHaveBeenCalledTimes(3);

    const [usage] = await database.db.select().from(cvAiUsageDaily);
    expect(usage?.count).toBe(3);
    const rows = await allRequests();
    expect(rows).toHaveLength(10);
    expect(new Set(rows.map((r) => r.id)).size).toBe(10);
    expect(
      rows.filter((r) => r.status === 'rate_limited' && r.errorCode === 'RATE_LIMITED'),
    ).toHaveLength(7);
  });

  it('provider 429 liên tục: thử lại 2 lần, trả AI_BUSY, hoàn lượt, ghi error_code', async () => {
    const fast = vi.fn<DoGenerate>(async () => {
      throw providerError(429);
    });
    const { app } = createAiTestContext({
      stores: createPgStores(database.db),
      doGenerate: { fast },
    });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/improve-text', {
        text: SECRET_TEXT,
        action: 'shorten',
        language: 'vi',
      });
      expect(res.status).toBe(503);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('AI_BUSY');
    });
    expect(fast).toHaveBeenCalledTimes(3);
    const [usage] = await database.db.select().from(cvAiUsageDaily);
    expect(usage?.count).toBe(0);
    const rows = await allRequests();
    expect(rows).toEqual([expect.objectContaining({ status: 'error', errorCode: 'AI_BUSY' })]);
  });

  it('model main quá tải → tự chuyển sang fast, lưu fallback_from, chỉ trừ 1 lượt', async () => {
    const main = vi.fn<DoGenerate>(async () => {
      throw providerError(503);
    });
    const fast = vi.fn<DoGenerate>(async () => jsonResult({ text: 'Kết quả từ model fast.' }));
    const { app } = createAiTestContext({
      stores: createPgStores(database.db),
      doGenerate: { main, fast },
    });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/improve-text', {
        text: SECRET_TEXT,
        action: 'translate',
        language: 'en',
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        model: 'gemini-3.5-flash-lite',
        fallbackFrom: 'gemini-3.8-flash',
      });
    });
    expect(main).toHaveBeenCalledTimes(3);
    expect(fast).toHaveBeenCalledTimes(1);
    const [usage] = await database.db.select().from(cvAiUsageDaily);
    expect(usage?.count).toBe(1);
    expect(await allRequests()).toEqual([
      expect.objectContaining({
        status: 'success',
        model: 'gemini-3.5-flash-lite',
        fallbackFrom: 'gemini-3.8-flash',
      }),
    ]);
  });

  it('cv_ai_requests không chứa nội dung người dùng gửi lên', async () => {
    const { app } = createAiTestContext({
      stores: createPgStores(database.db),
      doGenerate: { fast: async () => jsonResult({ text: 'Đã sửa xong.' }) },
    });
    await withServer(app, async (baseUrl) => {
      await postJson(baseUrl, '/api/cv-ai/improve-text', {
        text: SECRET_TEXT,
        action: 'fix',
        language: 'vi',
      });
      await postJson(baseUrl, '/api/cv-ai/improve-text', {
        text: SECRET_TEXT,
        action: 'nope',
        language: 'vi',
      });
    });
    const dump = await database.db.execute(
      sql`select row_to_json(r)::text as row from cv_ai_requests r`,
    );
    expect(dump.rows).toHaveLength(2);
    const text = JSON.stringify(dump.rows);
    for (const needle of ['Nguyễn Văn Giả', 'example.com', '0900 000 999', 'Đã sửa xong']) {
      expect(text).not.toContain(needle);
    }
  });
});
