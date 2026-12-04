import {
  ErrorResponseSchema,
  ReviewResponseSchema,
  TranslateCvResponseSchema,
} from '@cv-assist/cv-schema';
import { SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ResponseSchemaError, checkResponse, checkServerData } from '../../src/features/respond.js';
import { authHeaders, createAiTestContext, postJson, withServer } from '../helpers/app.js';
import { jsonResult, promptText, type DoGenerate } from '../helpers/mock-ai.js';

/*
 * D4 (v0.1.1): response sai schema là lỗi trong code của api. Trả 500 INTERNAL_ERROR (không phải
 * 400 "Dữ liệu gửi lên không hợp lệ"), hoàn lượt, và dòng cv_ai_requests ghi là lỗi.
 */

/** Làm cho lần kiểm schema kế tiếp của `schema` thất bại, giống một lỗi code làm response sai. */
function breakNextCheck(schema: z.ZodType) {
  return vi
    .spyOn(schema, 'safeParse')
    .mockImplementationOnce(() => z.string().safeParse(0) as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('checkResponse / checkServerData', () => {
  it('đúng schema thì trả dữ liệu đã kiểm; sai thì ResponseSchemaError, message không có dữ liệu', () => {
    const schema = z.object({ name: z.string() });
    expect(checkResponse(schema, { name: 'A' })).toEqual({ name: 'A' });
    let error: unknown;
    try {
      checkServerData(schema, { name: 42 });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ResponseSchemaError);
    expect((error as ResponseSchemaError).name).toBe('ResponseSchemaError');
    expect((error as ResponseSchemaError).paths).toEqual(['name']);
    expect((error as Error).message).toBe('Response không khớp schema.');
    expect((error as Error).message).not.toContain('42');
  });
});

describe('response sai schema → 500 và hoàn lượt', () => {
  it('/review: 500 INTERNAL_ERROR (không phải 400), hoàn lượt, log là lỗi, không lộ nội dung CV', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        suggestions: [
          {
            field: 'basics.summary',
            message: 'Nêu rõ vị trí mong muốn.',
            example: 'Lập trình viên Frontend với 3 năm kinh nghiệm React.',
          },
        ],
      }),
    );
    const { app, stores, logLines } = createAiTestContext({ doGenerate: { main } });
    breakNextCheck(ReviewResponseSchema);
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/review', { cv: SAMPLE_CV_VI });
      expect(res.status).toBe(500);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('INTERNAL_ERROR');
    });
    expect(main).toHaveBeenCalledTimes(1);
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests).toHaveLength(1);
    expect(stores.data.requests[0]).toMatchObject({
      feature: 'review',
      status: 'error',
      errorCode: 'INTERNAL_ERROR',
    });
    const failed = logLines.map((l) => JSON.parse(l)).find((e) => e.event === 'request_failed');
    expect(failed).toMatchObject({ errorName: 'ResponseSchemaError', httpStatus: 500 });
    expect(logLines.join('\n')).not.toContain(SAMPLE_CV_VI.basics.summary.slice(0, 30));
  });

  it('/translate-cv không ô nào cần dịch + response sai schema: chỉ hoàn lượt MỘT lần', async () => {
    // CV chỉ có tên, công cụ; model trả nguyên văn: không ô nào "đã dịch", bình thường được hoàn lượt
    const toolsOnly = {
      ...SAMPLE_CV_VI,
      basics: { ...SAMPLE_CV_VI.basics, label: 'Frontend Developer', summary: '' },
      work: [],
      education: [],
      certificates: [],
      awards: [],
      projects: [],
      activities: [],
      interests: [],
      skills: SAMPLE_CV_VI.skills.filter((skill) => /^[A-Za-z. ]+$/.test(skill.name)),
    };
    const main = vi.fn<DoGenerate>(async (options) => {
      const data = /<user_data>\n([\s\S]*?)\n<\/user_data>/.exec(promptText(options))![1]!;
      const { items } = JSON.parse(data) as { items: Array<{ id: string; text: string }> };
      return jsonResult({ items });
    });
    const { app, stores } = createAiTestContext({ doGenerate: { main } });
    const release = vi.spyOn(stores.quota, 'release');
    breakNextCheck(TranslateCvResponseSchema);
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/translate-cv', { cv: toolsOnly, to: 'en' });
      expect(res.status).toBe(500);
    });
    expect(release).toHaveBeenCalledTimes(1);
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests[0]).toMatchObject({ status: 'error', errorCode: 'INTERNAL_ERROR' });
  });

  it('bản nháp đọc từ database sai schema → 500, không phải 400', async () => {
    const { app, stores } = createAiTestContext({ aiEnabled: false });
    await withServer(app, async (baseUrl) => {
      const created = await postJson(baseUrl, '/api/cv-drafts', { cv: SAMPLE_CV_VI });
      expect(created.status).toBe(201);
      const { id } = (await created.json()) as { id: string };
      const stored = stores.data.drafts.get(id)!;
      // Dữ liệu hỏng trong database (ví dụ ghi tay): ngôn ngữ CV không có trong schema
      const corrupt = { ...SAMPLE_CV_VI, language: 'fr' } as unknown as typeof stored.cv;
      stores.data.drafts.set(id, { ...stored, cv: corrupt });
      const res = await fetch(`${baseUrl}/api/cv-drafts/${id}`, { headers: authHeaders() });
      expect(res.status).toBe(500);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('INTERNAL_ERROR');
    });
  });
});
