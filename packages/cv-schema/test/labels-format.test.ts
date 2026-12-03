import { describe, expect, it } from 'vitest';
import {
  CV_LABELS,
  EDITOR_TABS,
  EDITOR_TAB_IDS,
  FLUENCY_LABELS,
  FLUENCY_LEVELS,
  GENDER_LABELS,
  GENDERS,
  LANGUAGES,
  SECTION_KEYS,
  SECTION_LABELS,
  SKILL_CATEGORIES,
  SKILL_CATEGORY_LABELS,
  TEMPLATES,
  TEMPLATE_OPTIONS,
  formatAddress,
  formatDateRange,
  formatPartialDate,
} from '../src/index.js';

describe('nhãn', () => {
  it('mọi mục đều có tiêu đề ở cả hai ngôn ngữ (lỗi e)', () => {
    for (const language of LANGUAGES) {
      for (const key of SECTION_KEYS) {
        expect(SECTION_LABELS[language][key], `${language}.${key}`).toBeTruthy();
      }
    }
  });

  it('tiêu đề tiếng Anh không chứa chữ tiếng Việt có dấu', () => {
    for (const key of SECTION_KEYS) {
      expect(SECTION_LABELS.en[key]).toMatch(/^[A-Z ]+$/);
    }
  });

  it('mọi nhóm kỹ năng, giới tính và nhãn phụ đều có bản vi/en', () => {
    for (const language of LANGUAGES) {
      for (const c of SKILL_CATEGORIES) expect(SKILL_CATEGORY_LABELS[language][c]).toBeTruthy();
      for (const g of GENDERS) expect(GENDER_LABELS[language][g]).toBeTruthy();
      for (const f of FLUENCY_LEVELS) expect(FLUENCY_LABELS[language][f]).toBeTruthy();
      for (const value of Object.values(CV_LABELS[language])) expect(value).toBeTruthy();
    }
  });

  it('tab trình soạn đủ, đúng thứ tự, viết hoa chữ cái đầu đồng nhất (lỗi d)', () => {
    expect(EDITOR_TABS.map((t) => t.id)).toEqual([...EDITOR_TAB_IDS]);
    for (const { label } of EDITOR_TABS) {
      const [first, ...rest] = label.split(' ');
      expect(first?.[0], label).toBe(first?.[0]?.toLocaleUpperCase('vi'));
      expect(first?.slice(1), label).toBe(first?.slice(1).toLocaleLowerCase('vi'));
      for (const word of rest) expect(word, label).toBe(word.toLocaleLowerCase('vi'));
    }
    expect(EDITOR_TABS.find((t) => t.id === 'certificates')?.label).toBe('Chứng chỉ');
  });

  it('trình độ ngoại ngữ đúng nhãn vi/en đã duyệt', () => {
    expect(FLUENCY_LEVELS.map((f) => FLUENCY_LABELS.vi[f])).toEqual([
      'Cơ bản',
      'Giao tiếp',
      'Khá',
      'Thành thạo',
      'Bản ngữ',
    ]);
    expect(FLUENCY_LEVELS.map((f) => FLUENCY_LABELS.en[f])).toEqual([
      'Basic',
      'Conversational',
      'Intermediate',
      'Fluent',
      'Native',
    ]);
    expect(SECTION_LABELS.vi.languages).toBe('NGOẠI NGỮ');
    expect(SECTION_LABELS.en.languages).toBe('LANGUAGES');
  });

  it('có đủ 4 mẫu CV', () => {
    expect(TEMPLATE_OPTIONS.map((t) => t.id)).toEqual([...TEMPLATES]);
  });
});

describe('formatPartialDate', () => {
  it.each([
    ['', 'vi', ''],
    ['2021', 'vi', '2021'],
    ['2021-03', 'vi', '03/2021'],
    ['2021-03-05', 'vi', '05/03/2021'],
    ['2021', 'en', '2021'],
    ['2021-03', 'en', 'Mar 2021'],
    ['2021-12-05', 'en', '05 Dec 2021'],
    ['không phải ngày', 'vi', 'không phải ngày'],
  ] as const)('%s (%s) → %s', (value, language, expected) => {
    expect(formatPartialDate(value, language)).toBe(expected);
  });
});

describe('formatDateRange', () => {
  it('ghi "Hiện tại" / "Present" khi đang làm', () => {
    const range = { startDate: '2022-03', endDate: '', isCurrent: true };
    expect(formatDateRange(range, 'vi')).toBe('03/2022 – Hiện tại');
    expect(formatDateRange(range, 'en')).toBe('Mar 2022 – Present');
  });

  it('xử lý khi thiếu một hoặc cả hai ngày', () => {
    expect(formatDateRange({ startDate: '2020', endDate: '2021' }, 'vi')).toBe('2020 – 2021');
    expect(formatDateRange({ startDate: '2020-01', endDate: '' }, 'vi')).toBe('01/2020');
    expect(formatDateRange({ startDate: '', endDate: '' }, 'en')).toBe('');
  });
});

describe('formatAddress (không lặp tỉnh/thành)', () => {
  it.each([
    [
      '45 Nguyen Hue, District 1, Ho Chi Minh City',
      'Ho Chi Minh City',
      '45 Nguyen Hue, District 1, Ho Chi Minh City',
    ],
    ['123 Lê Lợi, Quận 1, TP. Hồ Chí Minh', 'Hồ Chí Minh', '123 Lê Lợi, Quận 1, TP. Hồ Chí Minh'],
    ['Số 8 Hai Bà Trưng, Hoàn Kiếm, Ha Noi', 'Hà Nội', 'Số 8 Hai Bà Trưng, Hoàn Kiếm, Ha Noi'],
    ['Số 8 Hai Bà Trưng, Hoàn Kiếm', 'Hà Nội', 'Số 8 Hai Bà Trưng, Hoàn Kiếm, Hà Nội'],
    ['', 'Đà Nẵng', 'Đà Nẵng'],
    ['Quận 7', '', 'Quận 7'],
  ])('"%s" + "%s" → "%s"', (address, city, expected) => {
    expect(formatAddress({ address, city })).toBe(expected);
  });
});
