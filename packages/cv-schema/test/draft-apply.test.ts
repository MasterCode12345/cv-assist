import { describe, expect, it } from 'vitest';
import {
  CvSchema,
  LIMITS,
  addLanguageCertificate,
  applyDraftSelection,
  createEmptyCv,
  createListItem,
  languageOfCertificate,
} from '../src/index.js';

describe('languageOfCertificate', () => {
  it.each([
    ['IELTS', 'Tiếng Anh'],
    ['IELTS Academic', 'Tiếng Anh'],
    ['TOEIC Listening & Reading', 'Tiếng Anh'],
    ['TOEFL iBT', 'Tiếng Anh'],
    ['VSTEP B2', 'Tiếng Anh'],
    ['Cambridge B2 First (FCE)', 'Tiếng Anh'],
    ['JLPT N2', 'Tiếng Nhật'],
    ['HSK 4', 'Tiếng Trung'],
    ['HSKK', 'Tiếng Trung'],
    ['TOPIK II', 'Tiếng Hàn'],
    ['DELF B1', 'Tiếng Pháp'],
    ['Goethe-Zertifikat B1', 'Tiếng Đức'],
  ])('%s → %s', (name, language) => {
    expect(languageOfCertificate(name)?.vi).toBe(language);
  });

  it.each([
    'Chứng chỉ Kế toán trưởng',
    'ACCA',
    'Microsoft Office Specialist (MOS)',
    'Google Ads Search Certification',
    'AWS Certified Cloud Practitioner',
    'PMP',
    'Chứng chỉ hành nghề dược',
  ])('%s không phải chứng chỉ ngoại ngữ', (name) => {
    expect(languageOfCertificate(name)).toBeNull();
  });

  it('tên ngoại ngữ theo ngôn ngữ của CV', () => {
    expect(languageOfCertificate('JLPT N3')).toEqual({ vi: 'Tiếng Nhật', en: 'Japanese' });
  });
});

describe('addLanguageCertificate', () => {
  it('chưa có ngoại ngữ đó → thêm dòng mới, trình độ để trống', () => {
    const result = addLanguageCertificate([], 'TOEIC', 'vi');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ language: 'Tiếng Anh', fluency: null, certificate: 'TOEIC' });
    expect(addLanguageCertificate([], 'TOEIC', 'en')[0]?.language).toBe('English');
  });

  it('đã có ngoại ngữ (ghi kiểu khác) và chưa có chứng chỉ → điền vào dòng đó', () => {
    for (const written of ['Tiếng Anh', 'tiếng anh', 'English', 'Anh']) {
      const english = createListItem('languages', { language: written, fluency: 'intermediate' });
      const result = addLanguageCertificate([english], 'IELTS', 'vi');
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: english.id,
        fluency: 'intermediate',
        certificate: 'IELTS',
      });
    }
  });

  it('đã có chứng chỉ khác → nối thêm; đã có đúng chứng chỉ đó → giữ nguyên', () => {
    const english = createListItem('languages', {
      language: 'Tiếng Anh',
      certificate: 'TOEIC 750',
    });
    expect(addLanguageCertificate([english], 'IELTS', 'vi')[0]?.certificate).toBe(
      'TOEIC 750, IELTS',
    );
    expect(addLanguageCertificate([english], 'TOEIC', 'vi')[0]?.certificate).toBe('TOEIC 750');
  });

  it('nối thêm mà vượt giới hạn độ dài → giữ nguyên', () => {
    const long = 'x'.repeat(LIMITS.languageCertificate - 3);
    const english = createListItem('languages', { language: 'Tiếng Anh', certificate: long });
    expect(addLanguageCertificate([english], 'IELTS', 'vi')[0]?.certificate).toBe(long);
  });

  it('đủ số dòng tối đa → không thêm', () => {
    const full = Array.from({ length: LIMITS.items.languages }, (_, i) =>
      createListItem('languages', { language: `Ngoại ngữ ${i}` }),
    );
    expect(addLanguageCertificate(full, 'TOPIK II', 'vi')).toHaveLength(LIMITS.items.languages);
  });
});

describe('applyDraftSelection', () => {
  const base = () =>
    createEmptyCv({
      language: 'vi',
      skills: [createListItem('skills', { name: 'Excel', category: 'tools' })],
      certificates: [createListItem('certificates', { name: 'ACCA' })],
    });

  it('chứng chỉ ngoại ngữ vào mục Ngoại ngữ, chứng chỉ khác vào mục Chứng chỉ', () => {
    const cv = applyDraftSelection(base(), {
      skills: [],
      certificates: [
        { name: 'Chứng chỉ Kế toán trưởng', issuer: 'Bộ Tài chính' },
        { name: 'IELTS', issuer: 'British Council / IDP' },
        { name: 'JLPT N3', issuer: '' },
      ],
    });
    expect(cv.certificates.map((c) => c.name)).toEqual(['ACCA', 'Chứng chỉ Kế toán trưởng']);
    expect(cv.languages.map((l) => [l.language, l.certificate])).toEqual([
      ['Tiếng Anh', 'IELTS'],
      ['Tiếng Nhật', 'JLPT N3'],
    ]);
    expect(CvSchema.safeParse(cv).success).toBe(true);
  });

  it('điền chức danh, mục tiêu; thêm kỹ năng chưa có; không nhân đôi chứng chỉ đã có', () => {
    const before = base();
    const cv = applyDraftSelection(before, {
      title: 'Kế toán tổng hợp',
      summary: 'Kế toán tổng hợp có kinh nghiệm thực tế.',
      skills: [
        { name: 'excel', category: 'tools' },
        { name: 'MISA', category: 'tools' },
      ],
      certificates: [{ name: 'acca', issuer: 'ACCA' }],
    });
    expect(cv.basics.label).toBe('Kế toán tổng hợp');
    expect(cv.basics.summary).toBe('Kế toán tổng hợp có kinh nghiệm thực tế.');
    expect(cv.skills.map((s) => s.name)).toEqual(['Excel', 'MISA']);
    expect(cv.certificates).toHaveLength(1);
    expect(before.skills).toHaveLength(1); // không sửa CV cũ (để Hoàn tác được)
  });

  it('không chọn chức danh/mục tiêu thì giữ nguyên giá trị cũ', () => {
    const before = createEmptyCv({ basics: { label: 'Cũ', summary: 'Mục tiêu cũ' } });
    const cv = applyDraftSelection(before, { skills: [], certificates: [] });
    expect(cv.basics.label).toBe('Cũ');
    expect(cv.basics.summary).toBe('Mục tiêu cũ');
  });
});
