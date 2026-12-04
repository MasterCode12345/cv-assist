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
      // Người dùng chọn "3–5 năm" (lưu là 3): "3 năm" là số đại diện, không phải số người dùng ghi
      expect(body.summaries).toEqual([
        'Kế toán tổng hợp với 3–5 năm kinh nghiệm, từng xử lý [X] hóa đơn mỗi tháng.',
        'Kế toán cẩn thận, mong muốn phát triển tại [tên công ty].',
      ]);
      expect(body.skills.professional).toEqual(['Lập báo cáo tài chính', 'Kê khai thuế']);
      expect(body.certifications.map((c) => c.name)).toEqual(['Chứng chỉ Kế toán trưởng', 'ACCA']);
      expect(body.model).toBe(MODEL_IDS.main);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('applicant tracking systems'); // giọng văn theo mẫu ATS
    expect(prompt).toContain(
      'Years of experience: 3–5 years (a range chosen by the candidate; the exact number is not known)',
    );
    expect(prompt).not.toMatch(/\b3 years\b/);
    expect(prompt).toContain('never state one specific number of years');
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

  it('model đóng ngoặc số đại diện ("[2] năm") → đúng khoảng người dùng chọn ("1–2 năm"), không thành placeholder', async () => {
    // Lặp lại kết quả smoke thật 2026-12-03 với gemini-3.5-flash-lite (khi đó prompt nhận "2 years")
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
        'Nhân sự Digital Marketing với 1–2 năm kinh nghiệm, mong muốn làm tại [tên công ty].',
      );
    });
  });

  it('bỏ phương án tự thêm bằng cấp/trường học; bỏ chứng chỉ tên cũ; bỏ tiền tố "Kỹ năng"', async () => {
    // Lặp lại kết quả smoke thật 2026-12-03 ("Cử nhân Marketing", "Google Analytics Individual Qualification")
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        ...DRAFT_OUTPUT,
        summaries: [
          'Nhân sự Digital Marketing với 2 năm kinh nghiệm triển khai quảng cáo đa kênh.',
          'Cử nhân Marketing năng động với 2 năm kinh nghiệm thực hiện chiến dịch quảng cáo.',
          'Chuyên viên Digital Marketing tốt nghiệp Đại học Kinh tế, mong muốn phát triển tại [tên công ty].',
        ],
        soft: ['Kỹ năng giải quyết vấn đề', 'Tư duy phản biện', 'Khả năng làm việc dưới áp lực'],
        certifications: [
          { name: 'Google Analytics Individual Qualification', issuer: 'Google' },
          { name: 'Google Analytics Certification', issuer: 'Google' },
          { name: 'Facebook Blueprint', issuer: 'Facebook' },
          { name: 'IELTS', issuer: 'British Council / IDP' },
        ],
      }),
    );
    const { app, logLines } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const body = AiDraftResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/draft', {
            ...DRAFT_REQUEST,
            industry: 'Marketing – Truyền thông',
            specialization: 'Digital Marketing',
            yearsOfExperience: 2,
          })
        ).json(),
      );
      expect(body.summaries).toEqual([
        'Nhân sự Digital Marketing với 1–2 năm kinh nghiệm triển khai quảng cáo đa kênh.',
      ]);
      expect(body.skills.soft).toEqual([
        'Giải quyết vấn đề',
        'Tư duy phản biện',
        'Làm việc dưới áp lực',
      ]);
      expect(body.certifications.map((c) => c.name)).toEqual([
        'Google Analytics Certification',
        'IELTS',
      ]);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('Nhân sự Marketing');
    expect(prompt).toContain('current official name');
    // log chỉ có số lượng, không có nội dung
    const events = logLines.map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(events.find((e) => e.event === 'cv_ai_output_cleaned')).toMatchObject({
      feature: 'draft',
      droppedItems: 4,
    });
    expect(logLines.join('\n')).not.toContain('Cử nhân');
  });

  it('bỏ phương án tự thêm loại nơi làm việc ("các agency", "tập đoàn") người dùng chưa khai', async () => {
    // Lặp lại kết quả smoke thật Phase 2.1 ("làm việc tại các agency và doanh nghiệp…")
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        ...DRAFT_OUTPUT,
        summaries: [
          'Nhân sự Digital Marketing với 2 năm kinh nghiệm, từng làm việc tại các agency và doanh nghiệp.',
          'Chuyên viên Digital Marketing, mong muốn phát triển trong môi trường tập đoàn đa quốc gia.',
          'Nhân sự Digital Marketing với 2 năm kinh nghiệm, mong muốn đóng góp cho doanh nghiệp.',
        ],
      }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const body = AiDraftResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/draft', {
            ...DRAFT_REQUEST,
            industry: 'Marketing – Truyền thông',
            specialization: 'Digital Marketing',
            yearsOfExperience: 2,
          })
        ).json(),
      );
      expect(body.summaries).toEqual([
        'Nhân sự Digital Marketing với 1–2 năm kinh nghiệm, mong muốn đóng góp cho doanh nghiệp.',
      ]);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('"agency"');
    expect(prompt).toContain('"doanh nghiệp FDI"');
  });

  it('khoảng năm (D8): số cụ thể người dùng chưa ghi → đúng khoảng (cụm đầu) hoặc [X]; log chỉ có số đếm', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        ...DRAFT_OUTPUT,
        summaries: [
          'Kế toán tổng hợp với 5 năm kinh nghiệm, trong đó 2 năm kinh nghiệm làm kế toán thuế.',
          'Kế toán viên với 3-5 năm kinh nghiệm lập báo cáo tài chính.',
          'Kế toán viên với [X] năm kinh nghiệm, mong muốn phát triển tại [tên công ty].',
        ],
      }),
    );
    const { app, logLines } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const body = AiDraftResponseSchema.parse(
        await (await postJson(baseUrl, '/api/cv-ai/draft', DRAFT_REQUEST)).json(),
      );
      expect(body.summaries).toEqual([
        'Kế toán tổng hợp với 3–5 năm kinh nghiệm, trong đó [X] năm kinh nghiệm làm kế toán thuế.',
        'Kế toán viên với 3–5 năm kinh nghiệm lập báo cáo tài chính.',
        'Kế toán viên với 3–5 năm kinh nghiệm, mong muốn phát triển tại [tên công ty].',
      ]);
    });
    const events = logLines.map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(events.find((e) => e.event === 'cv_ai_output_cleaned')).toMatchObject({
      feature: 'draft',
      fixedYears: 3,
    });
    expect(logLines.join('\n')).not.toContain('Kế toán tổng hợp với');
  });

  it('khoảng năm (D8): "Trên 10 năm" không thành "11 năm"; tiếng Anh; chưa có kinh nghiệm thì không điền số', async () => {
    const draft = async (body: Record<string, unknown>, summaries: string[]) => {
      const main = vi.fn<DoGenerate>(async () => jsonResult({ ...DRAFT_OUTPUT, summaries }));
      const { app } = createAiTestContext({ doGenerate: { main } });
      let result: string[] = [];
      await withServer(app, async (baseUrl) => {
        result = AiDraftResponseSchema.parse(
          await (await postJson(baseUrl, '/api/cv-ai/draft', { ...DRAFT_REQUEST, ...body })).json(),
        ).summaries;
      });
      return { summaries: result, prompt: promptText(main.mock.calls[0]![0]) };
    };
    const senior = await draft({ yearsOfExperience: 11 }, [
      'Kế toán trưởng với 11 năm kinh nghiệm.',
    ]);
    expect(senior.summaries).toEqual(['Kế toán trưởng với trên 10 năm kinh nghiệm.']);
    expect(senior.prompt).toContain('Years of experience: more than 10 years (a range');
    expect(senior.prompt).not.toContain('11');

    const english = await draft({ language: 'en' }, [
      'Accountant with 4 years of experience in tax reporting.',
    ]);
    expect(english.summaries).toEqual([
      'Accountant with 3–5 years of experience in tax reporting.',
    ]);

    const fresh = await draft({ yearsOfExperience: 0 }, [
      'Kế toán mới ra trường với 1 năm kinh nghiệm thực tập.',
    ]);
    expect(fresh.summaries).toEqual(['Kế toán mới ra trường với [X] năm kinh nghiệm thực tập.']);
    expect(fresh.prompt).toContain('Years of experience: none yet (student or fresh graduate)');
  });

  it('mọi phương án mục tiêu đều tự thêm bằng cấp → 502 AI_OUTPUT_INVALID, hoàn lượt', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        ...DRAFT_OUTPUT,
        summaries: [
          'Cử nhân Kế toán với 3 năm kinh nghiệm.',
          'Thạc sĩ Tài chính, 3 năm kinh nghiệm.',
        ],
      }),
    );
    const { app, stores, logLines } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/draft', DRAFT_REQUEST);
      expect(res.status).toBe(502);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('AI_OUTPUT_INVALID');
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests[0]).toMatchObject({
      status: 'error',
      errorCode: 'AI_OUTPUT_INVALID',
    });
    expect(logLines.join('\n')).toContain('"errorName":"UnsupportedCredentials"');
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
      restoredApproximations: 0,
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

  it('giữ từ ước lượng; kết quả chung chung có placeholder → hasPlaceholders = true', async () => {
    // Input của smoke thật 2026-12-03; output mô phỏng lỗi đã thấy (mất chữ "khoảng")
    const text =
      'Chạy quảng cáo Facebook và Google cho 3 dòng sản phẩm mỹ phẩm, ngân sách khoảng 50 triệu mỗi tháng. Viết nội dung fanpage, phối hợp với team thiết kế làm banner. Theo dõi số liệu hằng tuần và báo cáo cho trưởng phòng. Chiến dịch Tết vừa rồi doanh số tăng khá nhiều.';
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        bullets: [
          'Triển khai quảng cáo Facebook và Google cho 3 dòng sản phẩm mỹ phẩm với ngân sách 50 triệu đồng mỗi tháng.',
          'Viết nội dung fanpage và phối hợp với đội thiết kế làm banner.',
          'Tăng [X%] doanh số trong chiến dịch Tết.',
        ],
      }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/rewrite-bullets', {
        section: 'experience',
        title: 'Nhân viên Digital Marketing',
        text,
        language: 'vi',
      });
      const body = RewriteBulletsResponseSchema.parse(await res.json());
      expect(body.bullets[0]).toBe(
        'Triển khai quảng cáo Facebook và Google cho 3 dòng sản phẩm mỹ phẩm với ngân sách khoảng 50 triệu đồng mỗi tháng.',
      );
      expect(body.bullets[2]).toBe('Tăng [X%] doanh số trong chiến dịch Tết.');
      expect(body.hasPlaceholders).toBe(true);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('who did what');
    expect(prompt).toContain('approximation');
    expect(prompt).toContain('[X%]');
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

  it('viết xong mà tự thêm bằng cấp CV chưa có → error AI_OUTPUT_INVALID thay cho done, hoàn lượt', async () => {
    const main = vi.fn<DoStream>(async () =>
      textStream(['Cử nhân Công nghệ thông tin ', 'với 3 năm kinh nghiệm React.']),
    );
    const { app, stores, logLines } = createAiTestContext({ doStream: { main } });
    await withServer(app, async (baseUrl) => {
      const events = await readEvents(
        await postJson(baseUrl, '/api/cv-ai/summary', {
          ...SUMMARY_BODY,
          cv: { ...SUMMARY_BODY.cv, education: [] },
        }),
      );
      expect(events.map((e) => e.type)).toEqual(['start', 'delta', 'delta', 'error']);
      expect(events.at(-1)).toMatchObject({ type: 'error', code: 'AI_OUTPUT_INVALID' });
      expect((events.at(-1) as { message: string }).message).toContain('bằng cấp');
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests[0]).toMatchObject({
      status: 'error',
      errorCode: 'AI_OUTPUT_INVALID',
    });
    expect(logLines.join('\n')).toContain('"errorName":"UnsupportedCredentials"');
    expect(promptText(main.mock.calls[0]![0])).toContain('Nhân sự Marketing');
  });

  it('bằng cấp có trong mục Học vấn của CV → dùng được', async () => {
    const main = vi.fn<DoStream>(async () =>
      textStream(['Cử nhân Kỹ thuật phần mềm ', 'với 3 năm kinh nghiệm React.']),
    );
    const { app } = createAiTestContext({ doStream: { main } });
    await withServer(app, async (baseUrl) => {
      const events = await readEvents(await postJson(baseUrl, '/api/cv-ai/summary', SUMMARY_BODY));
      expect(events.at(-1)).toMatchObject({ type: 'done' });
    });
  });

  it('khoảng năm (D8): prompt nhận khoảng bằng chữ; số năm cụ thể người dùng chưa ghi không bao giờ được gửi', async () => {
    const cv = {
      ...SUMMARY_BODY.cv,
      target: { ...SUMMARY_BODY.cv.target, yearsOfExperience: 3 },
      summary: 'Lập trình viên Frontend có kinh nghiệm xây dựng ứng dụng web bằng React.',
    };
    const main = vi.fn<DoStream>(async () =>
      textStream([
        'Lập trình viên Frontend với hơn ',
        '4 năm kinh',
        ' nghiệm React và TypeScript. Có ',
        '7 năm kinh nghiệm làm việc nhóm. Mong muốn ',
        'đóng góp cho [tên công ty].',
      ]),
    );
    const { app, logLines } = createAiTestContext({ doStream: { main } });
    await withServer(app, async (baseUrl) => {
      const events = await readEvents(
        await postJson(baseUrl, '/api/cv-ai/summary', { ...SUMMARY_BODY, cv }),
      );
      const deltas = events
        .filter((e) => e.type === 'delta')
        .map((e) => (e as { text: string }).text);
      expect(deltas.join('')).toBe(
        'Lập trình viên Frontend với 3–5 năm kinh nghiệm React và TypeScript. Có [X] năm kinh nghiệm làm việc nhóm. Mong muốn đóng góp cho [tên công ty].',
      );
      // Chữ đã gửi không sửa được: số sai không bao giờ xuất hiện trong đoạn nào
      expect(deltas.some((d) => /hơn|4 năm|7 năm/u.test(d))).toBe(false);
      expect(deltas.length).toBeGreaterThan(1);
      expect(events.at(-1)).toMatchObject({ type: 'done' });
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain(
      'Years of experience: 3–5 years (a range chosen by the candidate; the exact number is not known)',
    );
    expect(prompt).not.toContain('3 years of experience');
    expect(prompt).toContain('never state one specific number of years');
    const events = logLines.map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(events.find((e) => e.event === 'cv_ai_output_cleaned')).toMatchObject({
      feature: 'summary',
      fixedYears: 2,
    });
  });

  it('số năm người dùng tự ghi trong CV thì giữ (mục tiêu hiện tại ghi "4 năm")', async () => {
    const cv = {
      ...SUMMARY_BODY.cv,
      target: { ...SUMMARY_BODY.cv.target, yearsOfExperience: 3 },
      summary: 'Lập trình viên Frontend với 4 năm kinh nghiệm React.',
    };
    const main = vi.fn<DoStream>(async () =>
      textStream(['Lập trình viên Frontend với 4 năm ', 'kinh nghiệm React và Next.js.']),
    );
    const { app } = createAiTestContext({ doStream: { main } });
    await withServer(app, async (baseUrl) => {
      const events = await readEvents(
        await postJson(baseUrl, '/api/cv-ai/summary', { ...SUMMARY_BODY, cv }),
      );
      expect(
        events
          .filter((e) => e.type === 'delta')
          .map((e) => (e as { text: string }).text)
          .join(''),
      ).toBe('Lập trình viên Frontend với 4 năm kinh nghiệm React và Next.js.');
    });
  });

  it('lỗi GIỮA CHỪNG → sự kiện error AI_INTERRUPTED tiếng Việt, không chuyển model, hoàn lượt', async () => {
    const main = vi.fn<DoStream>(async () =>
      textStream(['Lập trình viên Frontend ', 'có kinh nghiệm xây dựng ', 'với'], {
        errorAfter: 2,
      }),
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
