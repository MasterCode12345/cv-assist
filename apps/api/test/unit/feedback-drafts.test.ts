import {
  DRAFTS_PER_USER_MAX,
  DraftListResponseSchema,
  DraftSchema,
  ErrorResponseSchema,
} from '@cv-assist/cv-schema';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { describe, expect, it } from 'vitest';
import {
  authHeaders,
  createAiTestContext,
  createTestApp,
  postJson,
  withServer,
} from '../helpers/app.js';
import { createMemoryStores } from '../helpers/memory-stores.js';
import { jsonResult } from '../helpers/mock-ai.js';

describe('POST /api/cv-ai/feedback', () => {
  it('ghi feedback cho request AI của chính người dùng; request lạ hoặc của người khác → 404', async () => {
    const { app, stores } = createAiTestContext({
      doGenerate: { fast: async () => jsonResult({ text: 'ok' }) },
    });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/improve-text', {
        text: 'abc',
        action: 'fix',
        language: 'vi',
      });
      const requestId = res.headers.get('x-cv-ai-request-id')!;

      const ok = await postJson(baseUrl, '/api/cv-ai/feedback', {
        requestId,
        accepted: true,
        item: 'text',
      });
      expect(ok.status).toBe(204);

      const otherUser = await postJson(
        baseUrl,
        '/api/cv-ai/feedback',
        { requestId, accepted: false },
        { 'x-user-id': 'user-khac' },
      );
      expect(otherUser.status).toBe(404);
      expect(ErrorResponseSchema.parse(await otherUser.json()).error.message).toBe(
        'Không tìm thấy gợi ý ứng với requestId này.',
      );

      const unknown = await postJson(baseUrl, '/api/cv-ai/feedback', {
        requestId: globalThis.crypto.randomUUID(),
        accepted: true,
      });
      expect(unknown.status).toBe(404);
    });
    expect(stores.data.feedback).toEqual([
      expect.objectContaining({ accepted: true, item: 'text', userId: 'user-test-1' }),
    ]);
    // feedback không tạo thêm dòng cv_ai_requests
    expect(stores.data.requests).toHaveLength(1);
  });
});

describe('/api/cv-drafts (demo)', () => {
  it('tạo, liệt kê, đọc, sửa, xóa; người khác không thấy bản nháp', async () => {
    const app = createTestApp();
    await withServer(app, async (baseUrl) => {
      const created = await postJson(baseUrl, '/api/cv-drafts', {
        title: 'CV kế toán',
        cv: SAMPLE_CV_VI,
      });
      expect(created.status).toBe(201);
      const draft = DraftSchema.parse(await created.json());
      expect(draft.cv.basics.name).toBe(SAMPLE_CV_VI.basics.name);

      const list = DraftListResponseSchema.parse(
        await (await fetch(`${baseUrl}/api/cv-drafts`, { headers: authHeaders() })).json(),
      );
      expect(list.drafts).toEqual([
        expect.objectContaining({
          id: draft.id,
          title: 'CV kế toán',
          language: 'vi',
          template: 'modern',
        }),
      ]);

      const updated = await fetch(`${baseUrl}/api/cv-drafts/${draft.id}`, {
        method: 'PUT',
        headers: authHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ title: 'CV tiếng Anh', cv: SAMPLE_CV_EN }),
      });
      expect(updated.status).toBe(200);
      expect(DraftSchema.parse(await updated.json()).cv.language).toBe('en');

      const foreign = await fetch(`${baseUrl}/api/cv-drafts/${draft.id}`, {
        headers: authHeaders({ 'x-user-id': 'user-khac' }),
      });
      expect(foreign.status).toBe(404);

      const removed = await fetch(`${baseUrl}/api/cv-drafts/${draft.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      expect(removed.status).toBe(204);
      const gone = await fetch(`${baseUrl}/api/cv-drafts/${draft.id}`, { headers: authHeaders() });
      expect(gone.status).toBe(404);
    });
  });

  it('id sai định dạng → 404; CV sai schema → 400', async () => {
    await withServer(createTestApp(), async (baseUrl) => {
      expect((await fetch(`${baseUrl}/api/cv-drafts/abc`, { headers: authHeaders() })).status).toBe(
        404,
      );
      const bad = await postJson(baseUrl, '/api/cv-drafts', { cv: { language: 'fr' } });
      expect(bad.status).toBe(400);
    });
  });

  it(`tối đa ${DRAFTS_PER_USER_MAX} bản nháp mỗi người dùng`, async () => {
    const stores = createMemoryStores();
    for (let i = 0; i < DRAFTS_PER_USER_MAX; i++) {
      await stores.drafts.create('user-test-1', { title: `#${i}`, cv: SAMPLE_CV_VI });
    }
    await withServer(createTestApp({ stores }), async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-drafts', { cv: SAMPLE_CV_VI });
      expect(res.status).toBe(400);
      expect(ErrorResponseSchema.parse(await res.json()).error.message).toContain(
        `tối đa ${DRAFTS_PER_USER_MAX} bản nháp`,
      );
    });
  });

  it('nhận bản nháp có ảnh đại diện lớn (data URL ~400 KB)', async () => {
    const image = `data:image/jpeg;base64,${'A'.repeat(399_000)}`;
    await withServer(createTestApp(), async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-drafts', {
        cv: { ...SAMPLE_CV_VI, basics: { ...SAMPLE_CV_VI.basics, image } },
      });
      expect(res.status).toBe(201);
    });
  });
});
