import type { Language } from './enums.js';

/**
 * Nhóm số năm kinh nghiệm, khớp các lựa chọn "Năm kinh nghiệm" trên giao diện.
 * Dùng cho khóa cache gợi ý kỹ năng và cho prompt (để kết quả chỉ phụ thuộc vào nhóm).
 */
export const YEARS_BUCKETS = ['none', 'lt1', '1-2', '3-5', '6-10', '10+'] as const;
export type YearsBucket = (typeof YEARS_BUCKETS)[number];

export function yearsBucket(years: number): YearsBucket {
  if (years <= 0) return 'none';
  if (years < 1) return 'lt1';
  if (years < 3) return '1-2';
  if (years < 6) return '3-5';
  if (years <= 10) return '6-10';
  return '10+';
}

/**
 * Khoảng năm của từng nhóm, theo nhãn trên giao diện ("3–5 năm" → 3 và 5; "Trên 10 năm" → 10 và
 * không giới hạn trên). Người chọn nhóm chưa nói mình có đúng bao nhiêu năm.
 */
export const YEARS_BUCKET_RANGES: Readonly<
  Record<YearsBucket, { readonly min: number; readonly max: number | null }>
> = {
  none: { min: 0, max: 0 },
  lt1: { min: 0, max: 1 },
  '1-2': { min: 1, max: 2 },
  '3-5': { min: 3, max: 5 },
  '6-10': { min: 6, max: 10 },
  '10+': { min: 10, max: null },
};

const BUCKET_TEXT: Record<Language, Record<YearsBucket, string>> = {
  vi: {
    none: 'chưa có kinh nghiệm',
    lt1: 'dưới 1 năm',
    '1-2': '1–2 năm',
    '3-5': '3–5 năm',
    '6-10': '6–10 năm',
    '10+': 'trên 10 năm',
  },
  en: {
    none: 'no experience yet',
    lt1: 'less than 1 year',
    '1-2': '1–2 years',
    '3-5': '3–5 years',
    '6-10': '6–10 years',
    '10+': 'more than 10 years',
  },
};

/** Khoảng năm viết bằng chữ, giống nhãn trên giao diện: "3–5 năm", "trên 10 năm", "3–5 years". */
export const yearsBucketText = (bucket: YearsBucket, language: Language): string =>
  BUCKET_TEXT[language][bucket];
