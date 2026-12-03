import { ErrorResponseSchema, SkillsResponseSchema } from '@cv-assist/cv-schema';
import { describe, expect, it, vi } from 'vitest';
import {
  cleanSkillName,
  cleanSuggestions,
  excludeExisting,
  excludeTargets,
  skillCore,
} from '../../src/features/skills.js';
import { PROMPT_VERSION } from '../../src/prompts/index.js';
import { createAiTestContext, postJson, withServer } from '../helpers/app.js';
import { jsonResult, promptText, providerError, type DoGenerate } from '../helpers/mock-ai.js';

const REQUEST = {
  industry: 'Kế toán – Kiểm toán',
  specialization: 'Kế toán tổng hợp',
  yearsOfExperience: 3,
  language: 'vi',
  existingSkills: ['excel'],
};

const LLM_SKILLS = {
  professional: ['Lập báo cáo tài chính', '1. Quyết toán thuế TNDN', 'Đối chiếu công nợ.', 'Excel'],
  tools: ['Excel', 'MISA', 'SAP', 'misa'],
  soft: ['Cẩn thận, tỉ mỉ', 'Quản lý thời gian', 'Lập báo cáo tài chính'],
};

const skillsModel = () =>
  vi.fn<DoGenerate>(async () => jsonResult(LLM_SKILLS, { input: 210, output: 95, reasoning: 30 }));

describe('làm sạch gợi ý kỹ năng', () => {
  it('bỏ số thứ tự, dấu câu cuối, khoảng trắng thừa', () => {
    expect(cleanSkillName(' 1. Quyết toán thuế ')).toBe('Quyết toán thuế');
    expect(cleanSkillName('• Đối chiếu công nợ.')).toBe('Đối chiếu công nợ');
    expect(cleanSkillName('3D Modeling')).toBe('3D Modeling');
    expect(cleanSkillName('a'.repeat(81))).toBe('');
  });

  it('bỏ tiền tố/hậu tố thừa ("Kỹ năng", "Khả năng", "skills") nhưng giữ tên riêng', () => {
    expect(cleanSkillName('Kỹ năng giải quyết vấn đề')).toBe('Giải quyết vấn đề');
    expect(cleanSkillName('kĩ năng giao tiếp')).toBe('Giao tiếp');
    expect(cleanSkillName('Khả năng làm việc dưới áp lực')).toBe('Làm việc dưới áp lực');
    expect(cleanSkillName('Năng lực lãnh đạo')).toBe('Lãnh đạo');
    expect(cleanSkillName('Communication skills')).toBe('Communication');
    expect(cleanSkillName('Problem-solving skill')).toBe('Problem-solving');
    expect(cleanSkillName('Kỹ năng eTax')).toBe('eTax');
    // còn lại quá chung chung thì giữ nguyên
    expect(cleanSkillName('Kỹ năng mềm')).toBe('Kỹ năng mềm');
    expect(cleanSkillName('Soft skills')).toBe('Soft skills');
    // không phải tiền tố
    expect(cleanSkillName('Phát triển kỹ năng đội ngũ')).toBe('Phát triển kỹ năng đội ngũ');
  });

  it('bỏ trùng kể cả giữa các nhóm và không phân biệt hoa thường', () => {
    expect(cleanSuggestions(LLM_SKILLS)).toEqual({
      professional: ['Lập báo cáo tài chính', 'Quyết toán thuế TNDN', 'Đối chiếu công nợ', 'Excel'],
      tools: ['MISA', 'SAP'],
      soft: ['Cẩn thận, tỉ mỉ', 'Quản lý thời gian'],
    });
  });

  it('phần lõi của tên kỹ năng bỏ từ chỉ cấp độ và từ đệm', () => {
    expect(skillCore('Excel nâng cao')).toBe('excel');
    expect(skillCore('Sử dụng Excel (thành thạo)')).toBe('excel');
    expect(skillCore('Advanced Excel skills')).toBe('excel');
    expect(skillCore('Kỹ năng giao tiếp')).toBe('giao tiếp');
    expect(skillCore('Phần mềm MISA')).toBe('misa');
    expect(skillCore('Excel VBA')).toBe('excel vba');
    expect(skillCore('Kỹ năng')).toBe('kỹ năng'); // chỉ có từ đệm thì giữ nguyên
  });

  it('không gợi ý biến thể gần trùng với kỹ năng đã có, nhưng giữ kỹ năng chuyên sâu hơn', () => {
    const result = excludeExisting(
      {
        professional: ['Excel nâng cao', 'Excel VBA', 'Power Query', 'Kế toán thuế'],
        tools: ['Phần mềm MISA', 'HTKK', 'eTax'],
        soft: ['Kỹ năng giao tiếp', 'Quản lý thời gian'],
      },
      ['Excel', 'MISA', 'Giao tiếp'],
    );
    expect(result).toEqual({
      professional: ['Excel VBA', 'Power Query', 'Kế toán thuế'],
      tools: ['HTKK', 'eTax'],
      soft: ['Quản lý thời gian'],
    });
  });

  it('bỏ gợi ý trùng ngành/chuyên môn đã chọn, không phân biệt hoa thường và dấu', () => {
    const result = excludeTargets(
      {
        professional: [
          'KẾ TOÁN TỔNG HỢP',
          'Ke toan tong hop',
          'Kế toán thuế',
          'Kỹ năng kế toán tổng hợp',
        ],
        tools: ['MISA'],
        soft: ['Kế toán – Kiểm toán'],
      },
      ['Kế toán – Kiểm toán', 'Kế toán tổng hợp'],
    );
    expect(result).toEqual({ professional: ['Kế toán thuế'], tools: ['MISA'], soft: [] });
  });

  it('bỏ biến thể gần trùng ngay trong danh sách model trả về', () => {
    expect(
      cleanSuggestions({
        professional: ['Excel', 'Excel nâng cao'],
        tools: ['MISA', 'Phần mềm MISA'],
        soft: [],
      }),
    ).toEqual({ professional: ['Excel'], tools: ['MISA'], soft: [] });
  });

  it('loại kỹ năng người dùng đã có', () => {
    const result = excludeExisting(cleanSuggestions(LLM_SKILLS), ['EXCEL', ' sap ']);
    expect(result.professional).not.toContain('Excel');
    expect(result.tools).toEqual(['MISA']);
  });
});

describe('POST /api/cv-ai/skills', () => {
  it('trả gợi ý đúng schema, lần hai lấy từ cache và không gọi model, không trừ lượt', async () => {
    const fast = skillsModel();
    const { app, stores } = createAiTestContext({ doGenerate: { fast }, limit: 5 });
    await withServer(app, async (baseUrl) => {
      const first = await postJson(baseUrl, '/api/cv-ai/skills', REQUEST);
      expect(first.status).toBe(200);
      const body1 = SkillsResponseSchema.parse(await first.json());
      expect(body1.cached).toBe(false);
      expect(body1.professional).toEqual([
        'Lập báo cáo tài chính',
        'Quyết toán thuế TNDN',
        'Đối chiếu công nợ',
      ]);
      expect(first.headers.get('x-cv-ai-request-id')).toBe(body1.requestId);
      expect(first.headers.get('x-cv-ai-quota-remaining')).toBe('4');

      const second = await postJson(baseUrl, '/api/cv-ai/skills', {
        ...REQUEST,
        yearsOfExperience: 4, // cùng nhóm 3–5 năm
        existingSkills: [],
      });
      const body2 = SkillsResponseSchema.parse(await second.json());
      expect(body2.cached).toBe(true);
      expect(body2.professional).toContain('Excel');
      expect(second.headers.get('x-cv-ai-quota-remaining')).toBe('4');
    });
    expect(fast).toHaveBeenCalledTimes(1);
    const [entry] = [...stores.data.cache.values()];
    expect(entry?.hitCount).toBe(1);
    expect(entry?.promptVersion).toBe(PROMPT_VERSION);
    expect(stores.data.requests.map((r) => r.status)).toEqual(['success', 'cache_hit']);
    expect(stores.data.requests[0]).toMatchObject({
      feature: 'skills',
      provider: 'google',
      model: 'gemini-3.5-flash-lite',
      inputTokens: 210,
      outputTokens: 95,
      errorCode: null,
    });
    expect(stores.data.requests[1]).toMatchObject({ inputTokens: null, outputTokens: null });
  });

  it('gửi mức suy nghĩ thấp nhất của model fast và bọc dữ liệu người dùng', async () => {
    const fast = skillsModel();
    const { app } = createAiTestContext({ doGenerate: { fast } });
    await withServer(app, (baseUrl) => postJson(baseUrl, '/api/cv-ai/skills', REQUEST));
    const call = fast.mock.calls[0]![0];
    expect(call?.providerOptions).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'minimal' } },
    });
    expect(call?.responseFormat).toMatchObject({ type: 'json' });
    const text = promptText(call);
    expect(text).toContain('<user_data>\nIndustry: Kế toán – Kiểm toán');
    expect(text).toContain('3–5 years of experience');
    expect(text).toContain('Write in Vietnamese with complete and correct diacritics');
    expect(text).toContain('"HTKK", "eTax", "Hóa đơn điện tử", "MISA", "Fast Accounting", "Bravo"');
    expect(text).toContain('never list two variants of the same skill');
    expect(text).not.toContain('excel'); // existingSkills không vào prompt (không ảnh hưởng cache)
  });

  it('dữ liệu sai → 400 tiếng Việt, không gọi model, vẫn ghi một dòng log', async () => {
    const fast = skillsModel();
    const { app, stores } = createAiTestContext({ doGenerate: { fast } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/skills', {
        ...REQUEST,
        yearsOfExperience: -2,
      });
      expect(res.status).toBe(400);
      const body = ErrorResponseSchema.parse(await res.json());
      expect(body.error.message).toBe('Dữ liệu gửi lên không hợp lệ.');
    });
    expect(fast).not.toHaveBeenCalled();
    expect(stores.data.requests).toHaveLength(1);
    expect(stores.data.requests[0]).toMatchObject({
      status: 'error',
      errorCode: 'VALIDATION_ERROR',
    });
  });

  it('AI tắt → 503 AI_DISABLED và một dòng log', async () => {
    const { app, stores } = createAiTestContext({ aiEnabled: false });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/skills', REQUEST);
      expect(res.status).toBe(503);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('AI_DISABLED');
    });
    expect(stores.data.requests).toEqual([
      expect.objectContaining({ status: 'error', errorCode: 'AI_DISABLED', provider: null }),
    ]);
  });

  it('provider 429 hai lần rồi thành công → trả kết quả, ghi đúng token', async () => {
    const fast = vi
      .fn<DoGenerate>()
      .mockRejectedValueOnce(providerError(429))
      .mockRejectedValueOnce(providerError(429))
      .mockResolvedValueOnce(jsonResult(LLM_SKILLS, { input: 200, output: 80 }));
    const { app, stores } = createAiTestContext({ doGenerate: { fast } });
    await withServer(app, async (baseUrl) => {
      expect((await postJson(baseUrl, '/api/cv-ai/skills', REQUEST)).status).toBe(200);
    });
    expect(fast).toHaveBeenCalledTimes(3);
    expect(stores.data.requests[0]).toMatchObject({ status: 'success', outputTokens: 80 });
  });

  it('provider vẫn 429 sau 2 lần thử lại → 503 AI_BUSY tiếng Việt, hoàn lượt, ghi error_code', async () => {
    const fast = vi.fn<DoGenerate>(async () => {
      throw providerError(429, { retryDelaySeconds: 1 });
    });
    const { app, stores, logLines } = createAiTestContext({ doGenerate: { fast }, limit: 3 });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/skills', REQUEST);
      expect(res.status).toBe(503);
      const body = ErrorResponseSchema.parse(await res.json());
      expect(body.error.code).toBe('AI_BUSY');
      expect(body.error.message).toBe(
        'Dịch vụ AI đang quá tải hoặc đã chạm giới hạn số lượt mỗi phút. Vui lòng thử lại sau ít phút.',
      );
      expect(res.headers.get('retry-after')).toBe('1');
    });
    expect(fast).toHaveBeenCalledTimes(3);
    expect([...stores.data.usage.values()]).toEqual([0]); // lượt đã được hoàn
    expect(stores.data.requests).toEqual([
      expect.objectContaining({ status: 'error', errorCode: 'AI_BUSY' }),
    ]);
    const log = logLines.join('\n');
    expect(log).toContain('"attempts":3');
    expect(log).toContain('"providerStatus":429');
    expect(log).not.toContain('example.com'); // body/message của lỗi provider không bị log
    expect(log).not.toContain('CV content');
  });

  it('model trả JSON sai schema → 502 AI_OUTPUT_INVALID và hoàn lượt', async () => {
    const fast = vi.fn<DoGenerate>(async () => jsonResult({ professional: 'không phải mảng' }));
    const { app, stores } = createAiTestContext({ doGenerate: { fast } });
    await withServer(app, async (baseUrl) => {
      const res = await postJson(baseUrl, '/api/cv-ai/skills', REQUEST);
      expect(res.status).toBe(502);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('AI_OUTPUT_INVALID');
    });
    expect([...stores.data.usage.values()]).toEqual([0]);
    expect(stores.data.cache.size).toBe(0);
  });
});
