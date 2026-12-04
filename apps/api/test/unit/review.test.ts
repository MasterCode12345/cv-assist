import { ErrorResponseSchema, ReviewResponseSchema, reviewCv, type Cv } from '@cv-assist/cv-schema';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { describe, expect, it, vi } from 'vitest';
import { cleanSuggestions } from '../../src/features/review.js';
import { renderReviewCv } from '../../src/prompts/index.js';
import { createAiTestContext, postJson, withServer } from '../helpers/app.js';
import { MODEL_IDS, jsonResult, promptText, type DoGenerate } from '../helpers/mock-ai.js';

/** Mọi thông tin cá nhân của CV mẫu: không bao giờ được có trong prompt. */
function personalValues(cv: Cv): string[] {
  const b = cv.basics;
  return [
    b.name,
    b.email,
    b.phone,
    b.dateOfBirth,
    b.location.address,
    b.location.city,
    b.email.split('@')[0]!,
    b.phone.slice(-6),
  ].filter(Boolean);
}

const MODEL_OUTPUT = {
  suggestions: [
    {
      field: '[work.0.highlights.1]',
      message: 'Nêu rõ tác động của việc tối ưu tốc độ tải trang.',
      example:
        'Tối ưu thời gian tải trang chủ từ 4,2 giây xuống 1,8 giây, giúp tỉ lệ thoát giảm 35%.',
    },
    {
      field: 'basics.email',
      message: 'Nên dùng email có họ tên.',
      example: '',
    },
    {
      field: 'work.7.highlights.0',
      message: 'Góp ý cho kinh nghiệm không có.',
      example: '',
    },
    {
      field: 'work.1.highlights.9',
      message: 'Kinh nghiệm thứ hai nên thêm một gạch về kết quả.',
      example: 'Phối hợp với đội thiết kế để chuẩn hóa thư viện component.',
    },
    {
      field: 'basics.summary',
      message: 'Mục tiêu nên nêu rõ vị trí muốn ứng tuyển.',
      example: 'Thạc sĩ Kỹ thuật phần mềm với 3 năm kinh nghiệm Frontend.',
    },
    {
      field: 'basics.summary',
      message: 'Mục tiêu nên nêu rõ vị trí muốn ứng tuyển.',
      example: '',
    },
    {
      field: 'skills',
      message: 'Thêm Next.js nếu bạn đã dùng.',
      example: '',
    },
  ],
};

describe('POST /api/cv-ai/review', () => {
  it('điểm do code chấm; góp ý đã kiểm: bỏ trường không có hay thông tin cá nhân, chặn số và bằng cấp bịa', async () => {
    const main = vi.fn<DoGenerate>(async () => jsonResult(MODEL_OUTPUT));
    const { app, stores, logLines } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/review', { cv: SAMPLE_CV_VI });
      expect(res.status).toBe(200);
      const body = ReviewResponseSchema.parse(await res.json());
      const local = reviewCv(SAMPLE_CV_VI);
      // điểm và các mục kiểm tra giống hệt hàm chạy trên trình duyệt
      expect(body.score).toBe(local.score);
      expect(body.checks).toEqual(local.checks);
      expect(body.ready).toBe(true);
      expect(body.model).toBe(MODEL_IDS.main);
      expect(body.suggestions).toEqual([
        {
          field: 'work.0.highlights.1',
          section: 'experience',
          message: 'Nêu rõ tác động của việc tối ưu tốc độ tải trang.',
          // 4,2 và 1,8 có trong CV; 35% là số bịa
          example:
            'Tối ưu thời gian tải trang chủ từ 4,2 giây xuống 1,8 giây, giúp tỉ lệ thoát giảm [X%].',
        },
        {
          // gạch thứ 10 không có → lùi về danh sách gạch của kinh nghiệm đó
          field: 'work.1.highlights',
          section: 'experience',
          message: 'Kinh nghiệm thứ hai nên thêm một gạch về kết quả.',
          example: 'Phối hợp với đội thiết kế để chuẩn hóa thư viện component.',
        },
        {
          field: 'basics.summary',
          section: 'personal',
          message: 'Mục tiêu nên nêu rõ vị trí muốn ứng tuyển.',
          example: '', // "Thạc sĩ" không có trong CV → bỏ câu ví dụ, giữ lời góp ý
        },
        {
          field: 'skills',
          section: 'skills',
          message: 'Thêm Next.js nếu bạn đã dùng.',
          example: '',
        },
      ]);
      expect(res.headers.get('x-cv-ai-quota-remaining')).toBe('29');
    });

    const prompt = promptText(main.mock.calls[0]![0]);
    for (const value of personalValues(SAMPLE_CV_VI)) expect(prompt).not.toContain(value);
    expect(prompt).toContain('[work.0.highlights.0]');
    expect(prompt).toContain('Never give a score');
    expect(prompt).toContain('unfilled [placeholders] (work.0.highlights.0)'); // lỗi code đã thấy
    // Định hướng "3–5 năm" (lưu là 3) gửi dưới dạng khoảng, kèm quy tắc không chọn số trong khoảng
    expect(prompt).toContain('Years of experience: 3–5 years (a range chosen by the candidate');
    expect(prompt).not.toContain('3 years of experience');
    expect(prompt).toContain('never write one specific number of years');
    expect(stores.data.requests[0]).toMatchObject({ feature: 'review', status: 'success' });
    const cleaned = logLines
      .map((line) => JSON.parse(line))
      .find((l) => l.event === 'cv_ai_output_cleaned');
    expect(cleaned).toMatchObject({
      feature: 'review',
      droppedItems: 2,
      replacedNumbers: 1,
      droppedExamples: 1,
    });
    expect(logLines.join('\n')).not.toContain('Tối ưu thời gian'); // không log nội dung CV
  });

  it('ảnh không dùng để chấm và không gửi cho model; CV tiếng Anh: câu ví dụ bằng tiếng Anh', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        suggestions: [{ field: 'basics.summary', message: 'Rõ vị trí hơn.', example: '' }],
      }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    const image = `data:image/jpeg;base64,${'A'.repeat(4000)}`;
    await withServer(app, async (baseUrl) => {
      const withImage = { ...SAMPLE_CV_EN, basics: { ...SAMPLE_CV_EN.basics, image } };
      const res = await postJson(baseUrl, '/api/cv-ai/review', { cv: withImage });
      expect(res.status).toBe(200);
      const body = ReviewResponseSchema.parse(await res.json());
      expect(body.score).toBe(reviewCv(SAMPLE_CV_EN).score);
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).not.toContain('data:image');
    expect(prompt).toContain('"example" in English');
    for (const value of personalValues(SAMPLE_CV_EN)) expect(prompt).not.toContain(value);
  });

  it('mục không áp dụng (chưa có gì để kiểm) không gửi cho model như lỗi đã biết', async () => {
    const main = vi.fn<DoGenerate>(async () =>
      jsonResult({
        suggestions: [{ field: 'skills', message: 'Thêm kỹ năng chuyên môn.', example: '' }],
      }),
    );
    const { app } = createAiTestContext({ doGenerate: { main } });
    // Có kinh nghiệm nhưng chưa có gạch đầu dòng nào: động từ, số liệu không áp dụng
    const cv: Cv = {
      ...SAMPLE_CV_VI,
      basics: { ...SAMPLE_CV_VI.basics, summary: '' },
      work: SAMPLE_CV_VI.work.map((w) => ({ ...w, highlights: [] })),
      projects: [],
      activities: [],
    };
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/review', { cv });
      expect(res.status).toBe(200);
      const body = ReviewResponseSchema.parse(await res.json());
      const byId = new Map(body.checks.map((c) => [c.id, c]));
      expect(byId.get('bullets.metrics')).toMatchObject({ applicable: false, passed: false });
      expect(byId.get('summary.length')).toMatchObject({ applicable: false, passed: false });
    });
    const prompt = promptText(main.mock.calls[0]![0]);
    expect(prompt).toContain('the career objective is missing');
    expect(prompt).toContain('jobs with fewer than 2 bullets');
    expect(prompt).not.toContain('too few bullets with numbers');
    expect(prompt).not.toContain('do not start with an action verb');
    expect(prompt).not.toContain('too short or too long');
  });

  it('không còn góp ý nào dùng được → 502 AI_OUTPUT_INVALID, hoàn lượt', async () => {
    const { app, stores } = createAiTestContext({
      doGenerate: {
        main: async () =>
          jsonResult({
            suggestions: [
              { field: 'basics.phone', message: 'Đổi số điện thoại.', example: '' },
              { field: 'work.5', message: 'Không có.', example: '' },
            ],
          }),
      },
    });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/review', { cv: SAMPLE_CV_VI });
      expect(res.status).toBe(502);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('AI_OUTPUT_INVALID');
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.requests[0]).toMatchObject({ feature: 'review', status: 'error' });
  });

  it('body sai → 400, không trừ lượt', async () => {
    const main = vi.fn<DoGenerate>();
    const { app, stores } = createAiTestContext({ doGenerate: { main } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/review', { cv: { basics: 1 } });
      expect(res.status).toBe(400);
    });
    expect(main).not.toHaveBeenCalled();
    expect([...stores.data.usage.values()]).toEqual([]);
  });
});

describe('renderReviewCv và cleanSuggestions', () => {
  it('giữ đúng chỉ số phần tử; không có thông tin cá nhân', () => {
    const rendered = renderReviewCv(SAMPLE_CV_VI);
    expect(rendered.paths.has('work.1.highlights.1')).toBe(true);
    expect(rendered.paths.has('basics.email')).toBe(false);
    expect(rendered.paths.has('basics.name')).toBe(false);
    for (const value of personalValues(SAMPLE_CV_VI)) expect(rendered.text).not.toContain(value);
  });

  it('định hướng chỉ là khoảng năm bằng chữ: không có số đại diện, số trong khoảng không thành "có căn cứ"', () => {
    const cv = { ...SAMPLE_CV_VI, target: { ...SAMPLE_CV_VI.target, yearsOfExperience: 7 } };
    const rendered = renderReviewCv(cv);
    expect(rendered.text).toContain(
      'Years of experience: 6–10 years (a range chosen by the candidate; the exact number is not known)',
    );
    expect(rendered.text).not.toMatch(/\b7 years\b/u);
    expect(rendered.text).toContain('Target role: Công nghệ thông tin / Lập trình Frontend');
    expect(rendered.sources).not.toContainEqual(expect.stringContaining('years'));
    expect(
      renderReviewCv({ ...cv, target: { ...cv.target, yearsOfExperience: 0 } }).text,
    ).toContain('Years of experience: none yet (student or fresh graduate)');
  });

  it('câu ví dụ: số năm là số CV tự ghi; CV chỉ có khoảng thì không chọn số trong khoảng', () => {
    // CV mẫu tự ghi "3 năm kinh nghiệm" trong mục tiêu: số đó đứng trước định hướng "6–10 năm"
    const stated = { ...SAMPLE_CV_VI, target: { ...SAMPLE_CV_VI.target, yearsOfExperience: 7 } };
    const summaryExample = (cv: typeof stated, example: string) =>
      cleanSuggestions([{ field: 'basics.summary', message: 'Nêu số năm kinh nghiệm.', example }], {
        cv,
        ...renderReviewCv(cv),
      }).suggestions[0]!.example;
    expect(
      summaryExample(
        stated,
        'Lập trình viên Frontend với 7 năm kinh nghiệm, từng phục vụ 5000 người dùng.',
      ),
    ).toBe('Lập trình viên Frontend với 3 năm kinh nghiệm, từng phục vụ [X] người dùng.');

    // Mục tiêu không ghi số năm, định hướng "3–5 năm": không được viết 3, 4 hay 5 năm
    const range = {
      ...SAMPLE_CV_VI,
      target: { ...SAMPLE_CV_VI.target, yearsOfExperience: 3 },
      basics: {
        ...SAMPLE_CV_VI.basics,
        summary: 'Lập trình viên Frontend xây dựng ứng dụng web bằng React và TypeScript.',
      },
    };
    for (const written of ['3 năm', '4 năm', '5 năm', '[X] năm']) {
      expect(
        summaryExample(range, `Lập trình viên Frontend với ${written} kinh nghiệm React.`),
      ).toBe('Lập trình viên Frontend với 3–5 năm kinh nghiệm React.');
    }
    expect(summaryExample(range, 'Lập trình viên Frontend với 3–5 năm kinh nghiệm React.')).toBe(
      'Lập trình viên Frontend với 3–5 năm kinh nghiệm React.',
    );
    // Câu cho một dòng kinh nghiệm: số năm không có căn cứ thành [X], không thành khoảng tổng
    const work = cleanSuggestions(
      [
        {
          field: 'work.0.highlights.0',
          message: 'Nêu rõ thời gian.',
          example: 'Dẫn dắt nhóm với 4 năm kinh nghiệm quản lý dự án.',
        },
      ],
      { cv: range, ...renderReviewCv(range) },
    );
    expect(work.suggestions[0]!.example).toBe(
      'Dẫn dắt nhóm với [X] năm kinh nghiệm quản lý dự án.',
    );
  });

  it('câu ví dụ trùng nguyên văn dòng gốc thì bỏ; tối đa 5 góp ý', () => {
    const rendered = renderReviewCv(SAMPLE_CV_VI);
    const original = SAMPLE_CV_VI.work[1]!.highlights[0]!;
    const raw = [
      { field: 'work.1.highlights.0', message: 'Giữ nguyên.', example: original },
      ...Array.from({ length: 6 }, (_, i) => ({
        field: 'skills',
        message: `Góp ý ${i}`,
        example: '',
      })),
    ];
    const result = cleanSuggestions(raw, { cv: SAMPLE_CV_VI, ...rendered });
    expect(result.suggestions).toHaveLength(5);
    expect(result.suggestions[0]).toMatchObject({ field: 'work.1.highlights.0', example: '' });
  });
});
