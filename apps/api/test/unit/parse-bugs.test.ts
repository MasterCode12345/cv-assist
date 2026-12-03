import { ParseResponseSchema, type ParseResponse } from '@cv-assist/cv-schema';
import { describe, expect, it } from 'vitest';
import { MOCK_PARSED_CV } from '../../src/ai/mock-parse.js';
import { stripTrailingCity } from '../../src/features/parse/postprocess.js';
import type { ParsedCvLlm } from '../../src/prompts/parse.prompt.js';
import { createAiTestContext, withServer } from '../helpers/app.js';
import { expected, fixture, postParse } from '../helpers/files.js';
import { jsonResult } from '../helpers/mock-ai.js';

/*
 * Ba lỗi đã gặp khi bóc tách CV bằng model thật (SPEC mục 1), tái hiện bằng FIXTURE THẬT
 * (lớp chữ PDF có icon vùng Private Use, email xuống dòng ở "@", câu bị ngắt dòng) và đầu ra
 * model giả mang đúng lỗi đó. Test này fail trước khi có lớp làm sạch/kiểm tra chéo bằng code.
 */

const PUA_OR_BOX = /[-\u{F0000}-\u{10FFFD}�▯□]/u;

async function parseWith(file: string, output: ParsedCvLlm): Promise<ParseResponse> {
  const { app } = createAiTestContext({ doGenerate: { main: async () => jsonResult(output) } });
  return withServer(app, async (baseUrl) => {
    const res = await postParse(baseUrl, { bytes: fixture(file), name: file });
    expect(res.status).toBe(200);
    return ParseResponseSchema.parse(await res.json());
  });
}

describe('lỗi a: địa chỉ bị điền nhầm mẩu chữ khác ("Sanitizer and gmail.com")', () => {
  it('địa chỉ "Sanitizer and gmail.com" không được điền, có cảnh báo và hiện ở màn xem lại', async () => {
    const body = await parseWith('vi-2cot-marketing.pdf', MOCK_PARSED_CV);
    expect(body.cv.basics.location.address).toBe('');
    expect(body.warnings.map((w) => w.code)).toContain('ADDRESS_SUSPICIOUS');
    expect(body.uncertainFields).toContainEqual(
      expect.objectContaining({
        field: 'basics.location.address',
        value: 'Sanitizer and gmail.com',
        applied: false,
      }),
    );
  });

  it.each([
    ['Sanitizer and', 'bị cắt giữa câu / không giống địa chỉ'],
    ['lethimai.marketing@example.com', 'là email'],
    ['example.com', 'là tên miền'],
    ['0912 345 678', 'là SĐT'],
    ['LÊ THỊ MAI', 'trùng họ tên'],
    ['Số 99 Phố Không Có Trong File, Hà Nội', 'không có trong file'],
  ])('địa chỉ "%s" (%s) cũng bị giữ lại', async (address) => {
    const body = await parseWith('vi-2cot-marketing.pdf', {
      ...MOCK_PARSED_CV,
      basics: { ...MOCK_PARSED_CV.basics, address },
    });
    expect(body.cv.basics.location.address).toBe('');
    expect(body.uncertainFields.find((u) => u.field === 'basics.location.address')?.applied).toBe(
      false,
    );
  });

  it('địa chỉ đúng (có trong file, dù bị xuống dòng trong cột hẹp) được điền', async () => {
    const body = await parseWith('vi-2cot-marketing.pdf', {
      ...MOCK_PARSED_CV,
      basics: {
        ...MOCK_PARSED_CV.basics,
        address: 'Số 25 ngõ 102 Trần Duy Hưng, Cầu Giấy, Hà Nội',
      },
    });
    expect(body.cv.basics.location.address).toBe(expected('vi-2cot-marketing').basics.address);
    expect(body.warnings.map((w) => w.code)).not.toContain('ADDRESS_SUSPICIOUS');
  });
});

describe('lỗi b: ký tự "▯" từ icon font', () => {
  it('không trường nào còn ký tự vùng Private Use, "▯", "□" hay U+FFFD', async () => {
    const body = await parseWith('vi-2cot-marketing.pdf', MOCK_PARSED_CV);
    expect(JSON.stringify(body.cv)).not.toMatch(PUA_OR_BOX);
    const answer = expected('vi-2cot-marketing');
    expect(body.cv.basics.email).toBe(answer.basics.email);
    expect(body.cv.basics.phone).toBe(answer.basics.phone);
    expect(body.cv.skills.map((s) => s.name)).toEqual(answer.skills);
    expect(body.cv.work[0]?.highlights[1]).toBe(
      'Lên kế hoạch ra mắt dòng Hand Sanitizer and Body Mist, đạt 1.200 đơn trong tháng đầu.',
    );
  });

  it('email/SĐT có icon dính liền vẫn khớp với lớp chữ (icon cũng có trong lớp chữ PDF)', async () => {
    const body = await parseWith('en-2cot-frontend.pdf', {
      ...MOCK_PARSED_CV,
      detectedLanguage: 'en',
      basics: {
        ...MOCK_PARSED_CV.basics,
        name: 'Nguyen Hoang Long',
        email: 'long.nguyen.dev@example.com',
        phone: '0935 222 444',
        address: ' Hai Chau District, Da Nang',
        summary: '',
        dateOfBirth: '',
      },
    });
    expect(body.cv.basics.email).toBe('long.nguyen.dev@example.com');
    expect(body.cv.basics.phone).toBe('+84935222444');
    expect(body.cv.basics.location.address).toBe('Hai Chau District, Da Nang');
  });
});

describe('lỗi c: mục tiêu nghề nghiệp bị ngắt giữa câu', () => {
  it('mục tiêu và gạch đầu dòng bị xuống dòng giữa câu được nối lại (CV tiếng Việt)', async () => {
    const body = await parseWith('vi-2cot-marketing.pdf', MOCK_PARSED_CV);
    const answer = expected('vi-2cot-marketing');
    expect(body.cv.basics.summary).toBe(answer.basics.summary);
    expect(body.cv.basics.summary).not.toContain('\n');
    expect(body.cv.work[0]?.highlights[0]).toBe(
      'Quản lý ngân sách quảng cáo Facebook và Google khoảng 150 triệu đồng mỗi tháng.',
    );
  });

  it('CV tiếng Anh: từ bị ngắt bằng gạch nối được nối lại', async () => {
    const answer = expected('en-2cot-frontend');
    const body = await parseWith('en-2cot-frontend.pdf', {
      ...MOCK_PARSED_CV,
      detectedLanguage: 'en',
      basics: {
        ...MOCK_PARSED_CV.basics,
        name: 'Nguyen Hoang Long',
        email: 'long.nguyen.dev@example.com',
        phone: '0935 222 444',
        address: 'Hai Chau District, Da Nang',
        dateOfBirth: '',
        summary:
          'Front-end developer with 4 years of experience building re-\nsponsive web applications with React and TypeScript for inter-\nnationalization-heavy products. Comfortable working closely\nwith designers and back-end engineers, and interested in ac-\ncessibility and performance optimization.',
      },
    });
    expect(body.detectedLanguage).toBe('en');
    expect(body.cv.basics.summary).toBe(answer.basics.summary);
  });
});

describe('tỉnh/thành bị chép vào cả ô Địa chỉ (eval VIỆC 2, en-1cot-data-analyst)', () => {
  it.each([
    [
      '45 Nguyen Hue Street, District 1, Ho Chi Minh City',
      'Ho Chi Minh City',
      '45 Nguyen Hue Street, District 1',
    ],
    ['123 Lê Lợi, Quận 1, TP. Hồ Chí Minh', 'Hồ Chí Minh', '123 Lê Lợi, Quận 1'],
    ['Số 8 Hai Bà Trưng, Hoàn Kiếm, Ha Noi', 'Hà Nội', 'Số 8 Hai Bà Trưng, Hoàn Kiếm'],
    ['Số 8 Hai Bà Trưng, Hoàn Kiếm, Hà Nội', '', 'Số 8 Hai Bà Trưng, Hoàn Kiếm, Hà Nội'],
    ['Hà Nội', 'Hà Nội', 'Hà Nội'],
    ['District 7, Ho Chi Minh City', 'Da Nang', 'District 7, Ho Chi Minh City'],
  ])('"%s" + tỉnh/thành "%s" → "%s"', (address, city, result) => {
    expect(stripTrailingCity(address, city)).toBe(result);
  });

  it('bóc tách: địa chỉ không lặp lại tỉnh/thành đã có ô riêng', async () => {
    const body = await parseWith('vi-2cot-marketing.pdf', {
      ...MOCK_PARSED_CV,
      basics: {
        ...MOCK_PARSED_CV.basics,
        address: 'Số 25 ngõ 102 Trần Duy Hưng, Cầu Giấy, Hà Nội',
        city: 'Hà Nội',
      },
    });
    expect(body.cv.basics.location).toMatchObject({
      address: 'Số 25 ngõ 102 Trần Duy Hưng, Cầu Giấy',
      city: 'Hà Nội',
    });
  });
});
