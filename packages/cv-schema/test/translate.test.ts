import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  applyTranslation,
  collectTranslatableFields,
  fitsOneTranslation,
  isTranslatableField,
  translatableMaxLength,
  type TranslateItem,
} from '../src/index.js';
import { SAMPLE_CV_VI } from '../src/samples.js';

describe('collectTranslatableFields', () => {
  it('chỉ lấy ô nội dung, không lấy họ tên, liên hệ, ngày tháng, tên công ty / trường', () => {
    const fields = collectTranslatableFields(SAMPLE_CV_VI, 'en');
    const paths = fields.map((f) => f.field);
    expect(paths).toContain('basics.label');
    expect(paths).toContain('basics.summary');
    expect(paths).toContain('work.0.highlights.1');
    expect(paths).toContain('education.0.area');
    expect(paths).toContain('skills.6.name');
    expect(paths).toContain('projects.0.description');
    for (const path of paths) expect(isTranslatableField(path), path).toBe(true);
    const sent = fields.map((f) => f.text).join('\n');
    for (const secret of [
      SAMPLE_CV_VI.basics.name,
      SAMPLE_CV_VI.basics.email,
      SAMPLE_CV_VI.basics.phone,
      SAMPLE_CV_VI.basics.location.address,
      '2022-03',
    ]) {
      expect(sent).not.toContain(secret);
    }
    expect(
      paths.some(
        (p) =>
          /\.(?:name|institution|organization|issuer|awarder)$/.test(p) &&
          !/^(?:skills|certificates|projects|interests)\./.test(p),
      ),
    ).toBe(false);
    expect(paths.some((p) => p.startsWith('languages.'))).toBe(false);
  });

  it('bỏ ô trống và đoạn đã rõ là ngôn ngữ đích', () => {
    const cv = structuredClone(SAMPLE_CV_VI);
    cv.basics.summary =
      'Frontend developer with three years of experience building web applications with React and TypeScript for large product teams.';
    cv.basics.label = '';
    const paths = collectTranslatableFields(cv, 'en').map((f) => f.field);
    expect(paths).not.toContain('basics.summary');
    expect(paths).not.toContain('basics.label');
    expect(collectTranslatableFields(cv, 'vi').map((f) => f.field)).toContain('basics.summary');
  });

  it('giới hạn độ dài theo ô và theo lần dịch', () => {
    expect(translatableMaxLength('work.3.highlights.2')).toBe(LIMITS.highlight);
    expect(translatableMaxLength('basics.summary')).toBe(LIMITS.summary);
    expect(translatableMaxLength('basics.email')).toBeNull();
    expect(translatableMaxLength('work.0.name')).toBeNull();
    expect(fitsOneTranslation([{ field: 'basics.summary', text: 'a'.repeat(15_000) }])).toBe(true);
    expect(fitsOneTranslation([{ field: 'basics.summary', text: 'a'.repeat(15_001) }])).toBe(false);
  });
});

describe('applyTranslation', () => {
  const item = (
    field: string,
    original: string,
    translated: string,
    status: TranslateItem['status'] = 'translated',
  ): TranslateItem => ({
    field,
    section:
      field === 'basics.summary' ? 'summary' : (field.split('.')[0] as TranslateItem['section']),
    original,
    translated,
    status,
  });

  it('chỉ áp các mục được chọn, chỉ ô đã dịch, và đặt ngôn ngữ CV', () => {
    const cv = SAMPLE_CV_VI;
    const items = [
      item('basics.summary', cv.basics.summary, 'Frontend developer with 3 years of experience.'),
      item(
        'work.0.highlights.1',
        cv.work[0]!.highlights[1]!,
        'Cut home page load time from 4.2s to 1.8s.',
      ),
      item('skills.6.name', 'Làm việc nhóm', 'Teamwork'),
      item('skills.0.name', 'React', 'React', 'unchanged'),
      item('work.0.position', cv.work[0]!.position, cv.work[0]!.position, 'kept'),
    ];
    const { cv: next, applied } = applyTranslation(cv, items, {
      to: 'en',
      sections: new Set(['summary', 'work']),
    });
    expect(applied).toBe(2);
    expect(next.language).toBe('en');
    expect(next.basics.summary).toBe('Frontend developer with 3 years of experience.');
    expect(next.work[0]!.highlights[1]).toBe('Cut home page load time from 4.2s to 1.8s.');
    expect(next.skills[6]!.name).toBe('Làm việc nhóm'); // mục Kỹ năng không được chọn
    expect(next.work[0]!.name).toBe(cv.work[0]!.name);
    expect(cv.language).toBe('vi'); // không sửa CV gốc
  });

  it('ô đã bị người dùng sửa trong lúc chờ thì giữ bản đã sửa; ô ngoài phần dịch thì bỏ qua', () => {
    const cv = structuredClone(SAMPLE_CV_VI);
    const original = cv.basics.summary;
    cv.basics.summary = 'Mục tiêu đã sửa tay.';
    const { cv: next, applied } = applyTranslation(
      cv,
      [
        item('basics.summary', original, 'Translated.'),
        item('basics.name', cv.basics.name, 'Someone'),
      ],
      { to: 'en', sections: new Set(['summary', 'basics']) },
    );
    expect(applied).toBe(0);
    expect(next.basics.summary).toBe('Mục tiêu đã sửa tay.');
    expect(next.basics.name).toBe(cv.basics.name);
  });
});
