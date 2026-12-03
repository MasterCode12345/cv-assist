import {
  AiDraftResponseSchema,
  ErrorResponseSchema,
  RewriteBulletsResponseSchema,
  SummaryStreamEventSchema,
  toCompactCv,
  type SummaryStreamEvent,
} from '@cv-assist/cv-schema';
import { SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { describe, expect, it, vi } from 'vitest';
import { cleanBullets } from '../../src/features/rewrite-bullets.js';
import { createAiTestContext, postJson, withServer } from '../helpers/app.js';
import {
  MODEL_IDS,
  jsonResult,
  promptText,
  providerError,
  textStream,
  type DoGenerate,
  type DoStream,
} from '../helpers/mock-ai.js';

const busy: DoGenerate = async () => {
  throw providerError(503);
};

// ---- /draft -------------------------------------------------------------------------------

const DRAFT_REQUEST = {
  industry: 'Kế toán – Kiểm toán',
  specialization: 'Kế toán tổng hợp',
  yearsOfExperience: 3,
  template: 'ats',
  language: 'vi',
};

const DRAFT_OUTPUT = {
  titles: ['Kế toán tổng hợp', 'kế toán tổng hợp', '"Chuyên viên kế toán"', 'Kế toán viên', 'Thừa'],
  summaries: [
    'Kế toán tổng hợp với 3 năm kinh nghiệm, từng xử lý 500 hóa đơn mỗi tháng.',
    '- Kế toán cẩn thận, mong muốn phát triển tại [tên công ty].',
  ],
  professional: ['Kế toán tổng hợp', 'Lập báo cáo tài chính', 'Kê khai thuế'],
  tools: ['MISA', 'HTKK'],
  soft: ['Cẩn thận'],
  certifications: [
    { name: 'Chứng chỉ Kế toán trưởng', issuer: 'Bộ Tài chính' },
    { name: 'chứng chỉ kế toán trưởng', issuer: '' },
    { name: 'ACCA', issuer: 'ACCA' },
  ],
};

describe('POST /api/cv-ai/draft', () => {
  it('trả gợi ý đã làm sạch: bỏ trùng, chặn số bịa, lọc kỹ năng trùng chuyên môn', async () => {
    const main = vi.fn<DoGenerate>(async () => jsonResult(DRAFT_OUTPUT));
    const { app, stores } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/draft', DRAFT_REQUEST);
      expect(res.status).toBe(200);
      const body = AiDraftResponseSchema.parse(await res.json());
      expect(body.titles).toEqual(['Kế toán tổng hợp', 'Chuyên viên kế toán', 'Kế toán viên']);
      expect(body.summaries).toEqual([
        'Kế toán tổng hợp với 3 năm kinh nghiệm, từng xử lý [X] hóa đơn mỗi tháng.',
        'Kế toán cẩn thận, mong muốn phát triển tại [tên công ty].',
      ]);
      expect(body.skills.professional).toEqual(['Lập báo cáo tài chính', 'Kê khai thuế']);
      expect(body.certifications.map((c) => c.name)).toEqual(['Chứng chỉ Kế toán trưởng', 'ACCA']);
      expect(body.model).toBe(MODEL_IDS.main);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('applicant tracking systems'); // giọng văn theo mẫu ATS
    expect(prompt).toContain('Experience: 3 years');
    expect(stores.data.requests[0]).toMatchObject({ feature: 'draft', status: 'success' });
  });

  it('model main quá tải → tự chuyển sang fast', async () => {
    const { app } = createAiTestContext({
      doGenerate: { main: busy, fast: async () => jsonResult(DRAFT_OUTPUT) },
    });
    await withServer(app, async (baseUrl) => {
      const body = AiDraftResponseSchema.parse(
        await (await postJson(baseUrl, '/api/cv-ai/draft', DRAFT_REQUEST)).json(),
      );
      expect(body).toMatchObject({ model: MODEL_IDS.fast, fallbackFrom: MODEL_IDS.main });
    });
  });

  it('dưới 1 năm kinh nghiệm: "dưới 1 năm" không bị coi là số bịa', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({ ...DRAFT_OUTPUT, summaries: ['Kế toán với dưới 1 năm kinh nghiệm thực tập.'] }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const body = AiDraftResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/draft', { ...DRAFT_REQUEST, yearsOfExperience: 0.5 })
        ).json(),
      );
      expect(body.summaries[0]).toBe('Kế toán với dưới 1 năm kinh nghiệm thực tập.');
    });
  });

  it('model đóng ngoặc chính số năm người dùng đã cho ("[2] năm") → bỏ ngoặc, không thành placeholder', async () => {
    // Lặp lại đúng kết quả smoke thật 2026-12-03 với gemini-3.5-flash-lite
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        ...DRAFT_OUTPUT,
        summaries: [
          'Nhân sự Digital Marketing với [2] năm kinh nghiệm, mong muốn làm tại [tên công ty].',
        ],
      }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const body = AiDraftResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/draft', { ...DRAFT_REQUEST, yearsOfExperience: 2 })
        ).json(),
      );
      expect(body.summaries[0]).toBe(
        'Nhân sự Digital Marketing với 2 năm kinh nghiệm, mong muốn làm tại [tên công ty].',
      );
    });
  });
});

// ---- /rewrite-bullets ---------------------------------------------------------------------

const DESCRIPTION =
  'Phụ trách website bán hàng, tối ưu tốc độ tải trang từ 4,2 giây xuống 1,8 giây. Hướng dẫn 2 bạn thực tập.';

describe('lớp chặn số bịa trong gạch đầu dòng (cleanBullets)', () => {
  it('thay số không có trong input, bỏ ký hiệu đầu dòng, đánh dấu hasPlaceholders', () => {
    const result = cleanBullets(
      [
        '• Tối ưu tốc độ tải trang từ 4,2 giây xuống 1,8 giây, tăng 35% chuyển đổi',
        '2. Hướng dẫn 2 thực tập sinh và đào tạo thêm 5 nhân viên mới',
        'Hướng dẫn 2 thực tập sinh và đào tạo thêm 5 nhân viên mới',
        '   ',
      ],
      [DESCRIPTION],
    );
    expect(result.bullets).toEqual([
      'Tối ưu tốc độ tải trang từ 4,2 giây xuống 1,8 giây, tăng [X%] chuyển đổi',
      'Hướng dẫn 2 thực tập sinh và đào tạo thêm [X] nhân viên mới',
    ]);
    expect(result.hasPlaceholders).toBe(true);
    expect(result.replacedNumbers).toBe(3);
  });

  it('không có số mới và không có placeholder → hasPlaceholders = false', () => {
    const result = cleanBullets(['Phụ trách website bán hàng'], [DESCRIPTION]);
    expect(result).toEqual({
      bullets: ['Phụ trách website bán hàng'],
      hasPlaceholders: false,
      replacedNumbers: 0,
    });
  });

  it('cắt gạch quá dài theo ranh giới từ', () => {
    const long = `Xây dựng ${'hệ thống '.repeat(60)}`;
    const [bullet] = cleanBullets([long], ['']).bullets;
    expect(bullet!.length).toBeLessThanOrEqual(300);
    expect(bullet!.endsWith('…')).toBe(true);
  });
});

describe('POST /api/cv-ai/rewrite-bullets', () => {
  it('model bịa số → API trả placeholder, không bao giờ có số mới', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        bullets: [
          'Tối ưu tốc độ tải trang từ 4,2 giây xuống 1,8 giây, giúp doanh thu tăng 20%',
          'Hướng dẫn 2 thực tập sinh hoàn thành 12 tính năng',
        ],
      }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/rewrite-bullets', {
        section: 'experience',
        title: 'Lập trình viên Frontend',
        organization: 'Công ty Mẫu',
        text: DESCRIPTION,
        language: 'vi',
      });
      const body = RewriteBulletsResponseSchema.parse(await res.json());
      expect(body.bullets).toEqual([
        'Tối ưu tốc độ tải trang từ 4,2 giây xuống 1,8 giây, giúp doanh thu tăng [X%]',
        'Hướng dẫn 2 thực tập sinh hoàn thành [X] tính năng',
      ]);
      expect(body.hasPlaceholders).toBe(true);
      const numbers = body.bullets.join(' ').match(/\d+(?:[.,]\d+)?/g) ?? [];
      expect(numbers.every((n) => DESCRIPTION.includes(n))).toBe(true);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('Never invent numbers');
    expect(prompt).toContain('Role or project: Lập trình viên Frontend');
  });

  it('model trả danh sách rỗng → 502 và hoàn lượt', async () => {
    const { app, stores } = createAiTestContext({
      doGenerate: { main: async () => jsonResult({ bullets: ['  ', '-'] }) },
    });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/rewrite-bullets', {
        section: 'project',
        text: 'Làm dự án',
        language: 'vi',
      });
      expect(res.status).toBe(502);
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
  });
});

// ---- /summary (stream NDJSON) -------------------------------------------------------------

async function readEvents(res: Response): Promise<SummaryStreamEvent[]> {
  const text = await res.text();
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => SummaryStreamEventSchema.parse(JSON.parse(line)));
}

const SUMMARY_BODY = {
  cv: toCompactCv(SAMPLE_CV_VI),
  targetTitle: 'Lập trình viên Frontend',
  tone: 'confident',
  language: 'vi',
};

describe('POST /api/cv-ai/summary (stream)', () => {
  it('stream NDJSON: start → delta… → done; ghi token; prompt không có thông tin cá nhân', async () => {
    const main = vi.fn<DoStream>(async () =>
      textStream(['Lập trình viên ', 'Frontend với ', '3 năm kinh nghiệm.'], {
        usage: { input: 420, output: 55 },
      }),
    );
    const { app, stores } = createAiTestContext({ doStream: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/summary', SUMMARY_BODY);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/x-ndjson');
      const events = await readEvents(res);
      expect(events[0]).toMatchObject({ type: 'start', model: MODEL_IDS.main, fallbackFrom: null });
      expect(
        events
          .filter((e) => e.type === 'delta')
          .map((e) => (e as { text: string }).text)
          .join(''),
      ).toBe('Lập trình viên Frontend với 3 năm kinh nghiệm.');
      expect(events.at(-1)).toMatchObject({ type: 'done' });
    });
    expect(stores.data.requests[0]).toMatchObject({
      feature: 'summary',
      status: 'success',
      inputTokens: 420,
      outputTokens: 55,
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    for (const pii of [
      SAMPLE_CV_VI.basics.name,
      SAMPLE_CV_VI.basics.email,
      '0912',
      'Nguyễn Trãi',
    ]) {
      expect(prompt).not.toContain(pii);
    }
    expect(prompt).toContain('Target title: Lập trình viên Frontend');
    expect(prompt).toContain('Tone: confident');
    expect(main.mock.calls[0]![0].providerOptions).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'low' } },
    });
  });

  it('model main lỗi TRƯỚC chữ đầu tiên → tự chuyển sang fast', async () => {
    const main = vi.fn<DoStream>(async () => textStream(['x'], { errorAfter: 0 }));
    const fast = vi.fn<DoStream>(async () => textStream(['Từ ', 'model fast.']));
    const { app, stores } = createAiTestContext({ doStream: { main, fast } });
    await withServer(app, async (baseUrl) => {
      const events = await readEvents(await postJson(baseUrl, '/api/cv-ai/summary', SUMMARY_BODY));
      expect(events[0]).toMatchObject({
        type: 'start',
        model: MODEL_IDS.fast,
        fallbackFrom: MODEL_IDS.main,
      });
      expect(events.at(-1)).toMatchObject({ type: 'done' });
    });
    expect(main).toHaveBeenCalledTimes(3); // 1 lần + 2 lần thử lại
    expect(fast).toHaveBeenCalledTimes(1);
    expect(stores.data.requests[0]).toMatchObject({
      model: MODEL_IDS.fast,
      fallbackFrom: MODEL_IDS.main,
    });
  });

  it('cả hai model lỗi trước chữ đầu tiên → JSON 503 AI_BUSY (không phải stream), hoàn lượt', async () => {
    const failing: DoStream = async () => textStream(['x'], { errorAfter: 0 });
    const { app, stores } = createAiTestContext({ doStream: { main: failing, fast: failing } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/summary', SUMMARY_BODY);
      expect(res.status).toBe(503);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('AI_BUSY');
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
  });

  it('lỗi GIỮA CHỪNG → sự kiện error AI_INTERRUPTED tiếng Việt, không chuyển model, hoàn lượt', async () => {
    const main = vi.fn<DoStream>(async () =>
      textStream(['Lập trình viên ', 'Frontend ', 'với'], { errorAfter: 2 }),
    );
    const fast = vi.fn<DoStream>(async () => textStream(['không được dùng']));
    const { app, stores } = createAiTestContext({ doStream: { main, fast } });
    await withServer(app, async (baseUrl) => {
      const events = await readEvents(await postJson(baseUrl, '/api/cv-ai/summary', SUMMARY_BODY));
      expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'error']);
      expect(events.at(-1)).toEqual({
        type: 'error',
        code: 'AI_INTERRUPTED',
        message: 'AI bị gián đoạn khi đang viết. Vui lòng bấm Thử lại.',
      });
    });
    expect(fast).not.toHaveBeenCalled();
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests[0]).toMatchObject({ status: 'error', errorCode: 'AI_INTERRUPTED' });
  });
});
