import { describe, expect, it } from 'vitest';
import {
  CvSchema,
  LIMITS,
  createEmptyCv,
  createListItem,
  newId,
  upgradeLegacyCv,
  type CvInput,
} from '../src/index.js';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '../src/samples.js';

describe('CvSchema', () => {
  it('nhận object rỗng và điền giá trị mặc định', () => {
    const cv = CvSchema.parse({});
    expect(cv.schemaVersion).toBe(1);
    expect(cv.language).toBe('vi');
    expect(cv.template).toBe('modern');
    expect(cv.basics.name).toBe('');
    expect(cv.basics.gender).toBeNull();
    expect(cv.basics.location).toEqual({ address: '', city: '', countryCode: 'VN' });
    expect(cv.target.yearsOfExperience).toBeNull();
    expect(cv.work).toEqual([]);
  });

  it('nhận hai CV mẫu', () => {
    expect(CvSchema.safeParse(SAMPLE_CV_VI).success).toBe(true);
    expect(CvSchema.safeParse(SAMPLE_CV_EN).success).toBe(true);
    expect(SAMPLE_CV_EN.language).toBe('en');
  });

  it('điền mặc định cho phần tử thiếu trường', () => {
    const cv = CvSchema.parse({ work: [{ id: 'w1', name: 'Công ty A' }] });
    expect(cv.work[0]).toMatchObject({
      id: 'w1',
      name: 'Công ty A',
      position: '',
      isCurrent: false,
      highlights: [],
    });
  });

  it('bỏ các trường lạ', () => {
    const cv = CvSchema.parse({ basics: { name: 'A', password: 'x' }, unknown: 1 } as CvInput);
    expect(cv.basics).not.toHaveProperty('password');
    expect(cv).not.toHaveProperty('unknown');
  });

  it.each([
    ['tên quá dài', { basics: { name: 'a'.repeat(LIMITS.shortText + 1) } }],
    ['ngôn ngữ lạ', { language: 'fr' }],
    ['mẫu lạ', { template: 'fancy' }],
    ['ngày sai định dạng', { work: [{ id: 'w1', startDate: '03/2021' }] }],
    ['tháng 13', { work: [{ id: 'w1', startDate: '2021-13' }] }],
    ['ngày sinh thiếu ngày', { basics: { dateOfBirth: '1999-04' } }],
    ['số năm kinh nghiệm âm', { target: { yearsOfExperience: -1 } }],
    ['số năm không chia hết 0.5', { target: { yearsOfExperience: 1.3 } }],
    ['kỹ năng rỗng', { skills: [{ id: 's1', name: '   ' }] }],
    ['gạch đầu dòng quá dài', { work: [{ id: 'w1', highlights: ['a'.repeat(301)] }] }],
    [
      'quá nhiều kinh nghiệm',
      {
        work: Array.from({ length: LIMITS.items.work + 1 }, (_, i) => ({ id: `w${i}` })),
      },
    ],
  ])('từ chối: %s', (_label, input) => {
    expect(CvSchema.safeParse(input).success).toBe(false);
  });

  it('chấp nhận các dạng PartialDate hợp lệ', () => {
    for (const date of ['', '2021', '2021-03', '2021-03-15']) {
      expect(CvSchema.safeParse({ work: [{ id: 'w1', startDate: date }] }).success).toBe(true);
    }
  });
});

describe('factory', () => {
  it('newId trả về UUID', () => {
    expect(newId()).toMatch(/^[0-9a-f-]{36}$/);
    expect(newId()).not.toBe(newId());
  });

  it('createEmptyCv nhận sẵn ngôn ngữ, mẫu và định hướng', () => {
    const cv = createEmptyCv({
      language: 'en',
      template: 'ats',
      target: { industry: 'Kế toán', specialization: 'Kế toán thuế', yearsOfExperience: 0.5 },
    });
    expect(cv.language).toBe('en');
    expect(cv.template).toBe('ats');
    expect(cv.target.yearsOfExperience).toBe(0.5);
  });

  it('createListItem tạo phần tử có id và giá trị mặc định', () => {
    const work = createListItem('work', { name: 'Công ty B' });
    expect(work.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(work.name).toBe('Công ty B');
    expect(work.highlights).toEqual([]);

    const skill = createListItem('skills', { name: 'SQL', category: 'tools' });
    expect(skill).toMatchObject({ name: 'SQL', category: 'tools', level: null });
  });

  it('createListItem báo lỗi khi kỹ năng không có tên', () => {
    expect(() => createListItem('skills')).toThrow();
  });
});

describe('mục Ngoại ngữ (languages[])', () => {
  it('nhận ngoại ngữ có trình độ và chứng chỉ; trình độ mặc định null', () => {
    const cv = CvSchema.parse({
      languages: [
        { id: 'l1', language: 'Tiếng Anh', fluency: 'fluent', certificate: 'IELTS 7.0' },
        { id: 'l2', language: 'Tiếng Nhật' },
      ],
    });
    expect(cv.languages[0]).toEqual({
      id: 'l1',
      language: 'Tiếng Anh',
      fluency: 'fluent',
      certificate: 'IELTS 7.0',
    });
    expect(cv.languages[1]).toMatchObject({ fluency: null, certificate: '' });
    expect(SAMPLE_CV_VI.languages.map((l) => l.certificate)).toEqual(['TOEIC 750', 'JLPT N4']);
  });

  it.each([
    ['trình độ lạ', { languages: [{ id: 'l1', language: 'Anh', fluency: 'expert' }] }],
    ['quá 10 ngoại ngữ', { languages: Array.from({ length: 11 }, (_, i) => ({ id: `l${i}` })) }],
    [
      'nhóm kỹ năng "language" cũ',
      { skills: [{ id: 's1', name: 'Tiếng Anh', category: 'language' }] },
    ],
  ])('từ chối: %s', (_label, input) => {
    expect(CvSchema.safeParse(input).success).toBe(false);
  });

  it('upgradeLegacyCv chuyển kỹ năng nhóm "language" cũ sang languages[]', () => {
    const legacy = {
      skills: [
        { id: 's1', name: 'React', category: 'professional' },
        { id: 's2', name: 'Tiếng Anh (đọc hiểu tài liệu)', category: 'language' },
      ],
      languages: [{ id: 'l0', language: 'Tiếng Pháp', fluency: 'basic', certificate: '' }],
    };
    const cv = CvSchema.parse(upgradeLegacyCv(legacy));
    expect(cv.skills.map((s) => s.name)).toEqual(['React']);
    expect(cv.languages.map((l) => [l.language, l.fluency])).toEqual([
      ['Tiếng Pháp', 'basic'],
      ['Tiếng Anh (đọc hiểu tài liệu)', null],
    ]);
    // dữ liệu không có nhóm cũ thì giữ nguyên
    const modern = { skills: [{ id: 's1', name: 'SQL' }] };
    expect(upgradeLegacyCv(modern)).toBe(modern);
    expect(upgradeLegacyCv(null)).toBeNull();
  });
});
