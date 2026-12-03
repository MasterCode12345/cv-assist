import { ErrorResponseSchema } from '@cv-assist/cv-schema';
import { describe, expect, it } from 'vitest';
import {
  TEST_API_KEY,
  TEST_ENV,
  authHeaders,
  createAiTestContext,
  createMemoryLogger,
  createTestApp,
  postJson,
  withServer,
} from '../helpers/app.js';

describe('xác thực x-api-key', () => {
  it.each([
    ['thiếu khóa', {}],
    ['sai khóa', { 'x-api-key': 'wrong-key' }],
    ['khóa gần đúng', { 'x-api-key': `${TEST_API_KEY}x` }],
  ])('%s → 401 với thông báo tiếng Việt', async (_label, headers) => {
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`, { headers });
      expect(res.status).toBe(401);
      const body = ErrorResponseSchema.parse(await res.json());
      expect(body.error.code).toBe('UNAUTHORIZED');
      expect(body.error.message).toBe('Yêu cầu không được xác thực.');
    });
  });

  it('route không tồn tại mà không có khóa vẫn trả 401 (không lộ danh sách route)', async () => {
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/khong-ton-tai`);
      expect(res.status).toBe(401);
    });
  });
});

describe('x-user-id cho /api/*', () => {
  it.each([
    ['thiếu', { 'x-api-key': TEST_API_KEY }],
    ['ký tự lạ', { 'x-api-key': TEST_API_KEY, 'x-user-id': 'user@example.com' }],
    ['quá dài', { 'x-api-key': TEST_API_KEY, 'x-user-id': 'a'.repeat(129) }],
  ])('%s → 400', async (_label, headers) => {
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/cv-ai/status`, { headers });
      expect(res.status).toBe(400);
      const body = ErrorResponseSchema.parse(await res.json());
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  it('/health chỉ cần x-api-key', async () => {
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`, { headers: { 'x-api-key': TEST_API_KEY } });
      expect(res.status).toBe(200);
    });
  });
});

describe('/health', () => {
  it('database ổn → 200', async () => {
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`, { headers: authHeaders() });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: 'ok', db: 'ok' });
      expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
      expect(res.headers.get('x-powered-by')).toBeNull();
    });
  });

  it('database lỗi → 503', async () => {
    const app = createTestApp({ checkDb: async () => false });
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`, { headers: authHeaders() });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ status: 'degraded', db: 'error' });
    });
  });
});

describe('/api/cv-ai/status', () => {
  it('AI tắt → aiEnabled false, quota null', async () => {
    const { app } = createAiTestContext({ aiEnabled: false });
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/cv-ai/status`, { headers: authHeaders() });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ aiEnabled: false, quota: null, freeTier: false });
    });
  });

  it('AI bật → trả số lượt còn lại của đúng người dùng (body và header), không trừ lượt', async () => {
    const { app } = createAiTestContext({ limit: 5 });
    await withServer(app, async (baseUrl) => {
      await postJson(baseUrl, '/api/cv-ai/improve-text', {
        text: 'Viết lại câu này.',
        action: 'fix',
        language: 'vi',
      });
      for (let i = 0; i < 2; i++) {
        const res = await fetch(`${baseUrl}/api/cv-ai/status`, { headers: authHeaders() });
        expect(await res.json()).toEqual({
          aiEnabled: true,
          quota: { limit: 5, remaining: 4 },
          freeTier: false,
        });
        expect(res.headers.get('x-cv-ai-quota-remaining')).toBe('4');
        expect(res.headers.get('x-cv-ai-quota-limit')).toBe('5');
      }
      const other = await fetch(`${baseUrl}/api/cv-ai/status`, {
        headers: authHeaders({ 'x-user-id': 'nguoi-khac' }),
      });
      expect(((await other.json()) as { quota: unknown }).quota).toEqual({
        limit: 5,
        remaining: 5,
      });
    });
  });
});

describe('/api/cv-ai/status: key miễn phí', () => {
  it('CV_AI_FREE_TIER=true → freeTier true (giao diện upload cảnh báo không tải CV thật)', async () => {
    const app = createTestApp({ env: { ...TEST_ENV, CV_AI_FREE_TIER: true } });
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/cv-ai/status`, { headers: authHeaders() });
      expect(((await res.json()) as { freeTier: boolean }).freeTier).toBe(true);
    });
  });
});

describe('lỗi chung', () => {
  it('route không tồn tại → 404 NOT_FOUND', async () => {
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/khong-ton-tai`, { headers: authHeaders() });
      expect(res.status).toBe(404);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('NOT_FOUND');
    });
  });

  it('JSON sai cú pháp → 400', async () => {
    const { app } = createAiTestContext();
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/cv-ai/improve-text`, {
        method: 'POST',
        headers: authHeaders({ 'content-type': 'application/json' }),
        body: '{"a":',
      });
      expect(res.status).toBe(400);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('VALIDATION_ERROR');
    });
  });

  it('body quá 256 KB → 413 INPUT_TOO_LONG', async () => {
    const { app } = createAiTestContext();
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/cv-ai/improve-text`, {
        method: 'POST',
        headers: authHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ text: 'a'.repeat(300 * 1024) }),
      });
      expect(res.status).toBe(413);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('INPUT_TOO_LONG');
    });
  });

  it('log HTTP không chứa header, query hay body', async () => {
    const { logger, lines } = createMemoryLogger();
    const app = createTestApp({ logger });
    await withServer(app, async (baseUrl) => {
      await fetch(`${baseUrl}/api/cv-ai/status?email=minhanh.nguyen@example.com`, {
        method: 'POST',
        headers: authHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ phone: '0912000111' }),
      });
    });
    const output = lines.join('\n');
    expect(lines.length).toBeGreaterThan(0);
    expect(output).not.toContain('example.com');
    expect(output).not.toContain('0912000111');
    expect(output).not.toContain(TEST_API_KEY);
    expect(output).not.toContain('user-test-1');
  });
});
