import {
  ErrorResponseSchema,
  ImproveTextResponseSchema,
  SkillsResponseSchema,
} from '@cv-assist/cv-schema';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AiFailure } from '../../src/ai/errors.js';
import type { StructuredRequest } from '../../src/ai/gateway.js';
import { TASK_TIMEOUTS } from '../../src/ai/timeouts.js';
import { createAiTestContext, postJson, withServer } from '../helpers/app.js';
import {
  createMockModels,
  createTestGateway,
  jsonResult,
  MODEL_IDS,
  providerError,
  type DoGenerate,
} from '../helpers/mock-ai.js';

const busy: DoGenerate = async () => {
  throw providerError(503);
};
/** Model treo tới khi bị hủy (mô phỏng model không phản hồi). */
const hang: DoGenerate = (options) =>
  new Promise((_resolve, reject) => {
    options.abortSignal?.addEventListener('abort', () => reject(options.abortSignal?.reason));
  });
const ok = (text: string) =>
  vi.fn<DoGenerate>(async () => jsonResult({ text }, { input: 90, output: 30 }));

const request = (
  overrides: Partial<StructuredRequest<{ text: string }>> = {},
): StructuredRequest<{ text: string }> => ({
  tier: 'main',
  thinking: 'lowest',
  instructions: 'test',
  prompt: 'test',
  schema: z.object({ text: z.string() }),
  timeoutMs: 1000,
  fallbackTimeoutMs: 1000,
  ...overrides,
});

describe('gateway: tự chuyển model main → fast', () => {
  it('main vẫn 503 sau 2 lần thử lại → gọi fast đúng 1 lần, trả kết quả của fast', async () => {
    const main = vi.fn<DoGenerate>(busy);
    const fast = ok('từ model fast');
    const gateway = createTestGateway(createMockModels({ main, fast }));
    const result = await gateway.generateStructured(request());
    expect(result).toMatchObject({
      output: { text: 'từ model fast' },
      modelId: MODEL_IDS.fast,
      fallbackFrom: MODEL_IDS.main,
      attempts: 4,
      usage: { inputTokens: 90, outputTokens: 30 },
    });
    expect(main).toHaveBeenCalledTimes(3);
    expect(fast).toHaveBeenCalledTimes(1);
    // model fast dùng mức suy nghĩ thấp nhất của chính nó
    expect(fast.mock.calls[0]![0].providerOptions).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'minimal' } },
    });
  });

  it('main 429 → cũng chuyển sang fast', async () => {
    const main = vi.fn<DoGenerate>(async () => {
      throw providerError(429);
    });
    const gateway = createTestGateway(createMockModels({ main, fast: ok('ok') }));
    expect((await gateway.generateStructured(request())).fallbackFrom).toBe(MODEL_IDS.main);
  });

  it('main treo quá thời gian chờ → chuyển sang fast', async () => {
    const fast = ok('ok');
    const gateway = createTestGateway(createMockModels({ main: hang, fast }));
    const result = await gateway.generateStructured(request({ timeoutMs: 40 }));
    expect(result.modelId).toBe(MODEL_IDS.fast);
    expect(fast).toHaveBeenCalledTimes(1);
  });

  it('cả hai model đều lỗi → AiFailure của model fast, ghi nhận đã chuyển model', async () => {
    const fast = vi.fn<DoGenerate>(busy);
    const gateway = createTestGateway(createMockModels({ main: busy, fast }));
    const error = await gateway.generateStructured(request()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiFailure);
    expect(error).toMatchObject({
      code: 'AI_BUSY',
      meta: { model: MODEL_IDS.fast, fallbackFrom: MODEL_IDS.main, attempts: 4 },
    });
    expect(fast).toHaveBeenCalledTimes(1); // model dự phòng không retry
  });

  it.each([
    [
      'lỗi 400 (dữ liệu/cấu hình)',
      async () => Promise.reject(providerError(400)),
      'AI_PROVIDER_ERROR',
    ],
    ['output sai schema', async () => jsonResult({ khac: 1 }), 'AI_OUTPUT_INVALID'],
  ] as const)('%s → không chuyển model', async (_label, mainImpl, code) => {
    const fast = ok('ok');
    const gateway = createTestGateway(
      createMockModels({ main: vi.fn<DoGenerate>(mainImpl), fast }),
    );
    await expect(gateway.generateStructured(request())).rejects.toMatchObject({ code });
    expect(fast).not.toHaveBeenCalled();
  });

  it('không có fallbackTimeoutMs hoặc tier fast → không chuyển model', async () => {
    const fast = vi.fn<DoGenerate>(busy);
    const gateway = createTestGateway(createMockModels({ main: busy, fast }));
    const { fallbackTimeoutMs: _omit, ...noFallback } = request();
    await expect(gateway.generateStructured(noFallback)).rejects.toMatchObject({ code: 'AI_BUSY' });
    await expect(gateway.generateStructured(request({ tier: 'fast' }))).rejects.toMatchObject({
      code: 'AI_BUSY',
    });
    expect(fast).toHaveBeenCalledTimes(3); // chỉ là 3 lần thử của chính request tier fast
  });

  it('cấu hình thời gian chờ: chỉ tác vụ dùng model main mới có fallbackTimeoutMs', () => {
    expect(TASK_TIMEOUTS['improve-text:professional']).toHaveProperty('fallbackTimeoutMs');
    expect(TASK_TIMEOUTS['improve-text:translate']).toHaveProperty('fallbackTimeoutMs');
    expect(TASK_TIMEOUTS.skills).not.toHaveProperty('fallbackTimeoutMs');
    expect(TASK_TIMEOUTS['improve-text:fix']).not.toHaveProperty('fallbackTimeoutMs');
  });
});

describe('HTTP: tự chuyển model ở /improve-text', () => {
  const body = { text: 'Mình làm kế toán 3 năm.', action: 'professional', language: 'vi' };

  it('chuyển thành công: 200, trả model đã dùng, ghi fallback_from, chỉ trừ 1 lượt', async () => {
    const { app, stores } = createAiTestContext({
      doGenerate: { main: busy, fast: ok('Kế toán viên với 3 năm kinh nghiệm.') },
      limit: 5,
    });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/improve-text', body);
      expect(res.status).toBe(200);
      const data = ImproveTextResponseSchema.parse(await res.json());
      expect(data).toMatchObject({
        text: 'Kế toán viên với 3 năm kinh nghiệm.',
        model: MODEL_IDS.fast,
        fallbackFrom: MODEL_IDS.main,
      });
      expect(res.headers.get('x-cv-ai-model')).toBe(MODEL_IDS.fast);
      expect(res.headers.get('x-cv-ai-model-fallback-from')).toBe(MODEL_IDS.main);
      expect(res.headers.get('x-cv-ai-quota-remaining')).toBe('4');
    });
    expect([...stores.data.usage.values()]).toEqual([1]);
    expect(stores.data.requests).toEqual([
      expect.objectContaining({
        status: 'success',
        model: MODEL_IDS.fast,
        fallbackFrom: MODEL_IDS.main,
        inputTokens: 90,
        outputTokens: 30,
      }),
    ]);
  });

  it('không cần chuyển: model main, fallbackFrom = null, không có header fallback', async () => {
    const { app, stores } = createAiTestContext({ doGenerate: { main: ok('ok') } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/improve-text', body);
      const data = ImproveTextResponseSchema.parse(await res.json());
      expect(data).toMatchObject({ model: MODEL_IDS.main, fallbackFrom: null });
      expect(res.headers.get('x-cv-ai-model-fallback-from')).toBeNull();
    });
    expect(stores.data.requests[0]).toMatchObject({ model: MODEL_IDS.main, fallbackFrom: null });
  });

  it('cả hai model lỗi: 503 AI_BUSY tiếng Việt, hoàn lượt, log ghi model fast + fallback_from', async () => {
    const { app, stores } = createAiTestContext({ doGenerate: { main: busy, fast: busy } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/improve-text', body);
      expect(res.status).toBe(503);
      expect(ErrorResponseSchema.parse(await res.json()).error.message).toMatch(/quá tải/);
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests).toEqual([
      expect.objectContaining({
        status: 'error',
        errorCode: 'AI_BUSY',
        model: MODEL_IDS.fast,
        fallbackFrom: MODEL_IDS.main,
      }),
    ]);
  });

  it('/skills (model fast) trả model đã dùng, kể cả khi lấy từ cache', async () => {
    const fast = vi.fn<DoGenerate>(async () =>
      jsonResult({ professional: ['A'], tools: [], soft: [] }),
    );
    const { app } = createAiTestContext({ doGenerate: { fast } });
    const skills = { industry: 'X', specialization: 'Y', yearsOfExperience: 1, language: 'vi' };
    await withServer(app, async (baseUrl) => {
      for (const cached of [false, true]) {
        const data = SkillsResponseSchema.parse(
          await (await postJson(baseUrl, '/api/cv-ai/skills', skills)).json(),
        );
        expect(data).toMatchObject({ cached, model: MODEL_IDS.fast, fallbackFrom: null });
      }
    });
  });
});
