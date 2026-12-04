import type { Language } from '@cv-assist/cv-schema';

/*
 * Lớp kiểm bằng code cho mục tiêu nghề nghiệp do AI viết (dùng ở /match, Phase 7):
 * - số năm kinh nghiệm phải đúng số của CV (code tính, không để model đoán hay để [X]);
 * - không nối "A và B và C" trong cùng một vế câu: đổi thành "A, B và C".
 */

/** Số năm viết theo ngôn ngữ CV: 2,5 (vi) / 2.5 (en). */
export const formatYears = (years: number, language: Language): string =>
  language === 'vi' ? String(years).replace('.', ',') : String(years);

// Số hoặc chỗ trống ([X], [số năm]) đứng trước "năm kinh nghiệm" / "năm làm việc" (có thể có "+").
const YEARS_VI =
  /(?:\[[^\]]*\]|\d+(?:[.,]\d+)?)(?:\s*\+)?\s*năm(?=\s+(?:kinh\s+nghiệm|làm\s+việc))/giu;
// Chỗ trống tự mang nghĩa số năm: "[số năm] kinh nghiệm".
const YEARS_SLOT_VI = /\[[^\]]*năm[^\]]*\](?=\s+(?:kinh\s+nghiệm|làm\s+việc))/giu;
const YEARS_EN =
  /(?:\[[^\]]*\]|\d+(?:\.\d+)?)(?:\s*\+)?\s*years?(?=\s+of\s+(?:[\w-]+\s+)?(?:experience|work))/giu;
const YEARS_SLOT_EN = /\[[^\]]*years?[^\]]*\](?=\s+of\s+(?:[\w-]+\s+)?(?:experience|work))/giu;

/**
 * Đặt đúng số năm kinh nghiệm của CV vào câu: "[X] năm kinh nghiệm", "7 năm làm việc",
 * "[số năm] kinh nghiệm" → "3 năm …". `years` null (CV chưa rõ) thì không đổi gì.
 */
export function fixYearsOfExperience(
  text: string,
  years: number | null,
  language: Language,
): { text: string; fixed: number } {
  if (years === null) return { text, fixed: 0 };
  const value = formatYears(years, language);
  const replacement =
    language === 'vi' ? `${value} năm` : `${value} ${years === 1 ? 'year' : 'years'}`;
  let fixed = 0;
  let result = text;
  for (const pattern of language === 'vi' ? [YEARS_VI, YEARS_SLOT_VI] : [YEARS_EN, YEARS_SLOT_EN]) {
    result = result.replace(pattern, (match) => {
      if (match === replacement) return match;
      fixed += 1;
      return replacement;
    });
  }
  return { text: result, fixed };
}

const CONJUNCTION: Record<Language, RegExp> = {
  vi: /\s+và\s+/giu,
  en: /\s+and\s+/giu,
};

// Ranh giới vế câu: dấu câu đứng trước khoảng trắng hoặc cuối chuỗi ("Next.js", "4,2" không cắt), xuống dòng.
const CLAUSE_BOUNDARY = /([,;:.!?]+(?=\s|$)|\n)/u;

/**
 * "React và TypeScript và Git" → "React, TypeScript và Git": trong một vế câu chỉ giữ lại "và" /
 * "and" cuối, các chỗ nối trước đó thành dấu phẩy. Hai "và" ở hai vế khác nhau (cách bởi dấu phẩy)
 * là câu bình thường, không đổi.
 */
export function joinChainedConjunctions(
  text: string,
  language: Language,
): { text: string; fixed: number } {
  let fixed = 0;
  const parts = text.split(CLAUSE_BOUNDARY).map((part, index) => {
    if (index % 2 === 1) return part; // dấu câu / xuống dòng
    const matches = [...part.matchAll(CONJUNCTION[language])];
    if (matches.length < 2) return part;
    const lastIndex = matches.at(-1)!.index;
    fixed += matches.length - 1;
    return part.replace(CONJUNCTION[language], (match, offset: number) =>
      offset === lastIndex ? match : ', ',
    );
  });
  return { text: parts.join(''), fixed };
}
