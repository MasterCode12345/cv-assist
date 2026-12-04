import type { Language } from '@cv-assist/cv-schema';

/*
 * Lớp kiểm bằng code cho mục tiêu nghề nghiệp do AI viết (dùng ở /match, Phase 7):
 * - số năm kinh nghiệm phải là số CV có (code tính, không để model đoán hay để [X]);
 * - không nối "A và B và C" trong cùng một vế câu: đổi thành "A, B và C".
 */

/** Số năm viết theo ngôn ngữ CV: 2,5 (vi) / 2.5 (en). */
export const formatYears = (years: number, language: Language): string =>
  language === 'vi' ? String(years).replace('.', ',') : String(years);

const parseYears = (value: string): number => Number(value.replace(',', '.'));

// Mọi "N năm" / "N years" trong chữ của CV ("2 năm quản lý nhóm", "dự án kéo dài 1,5 năm").
const YEAR_NUMBERS = /(\d+(?:[.,]\d+)?)(?:\s*\+)?\s*(?:năm|years?)(?![\p{L}\d])/giu;

/** Các số năm có căn cứ trong chữ của CV: một câu nêu đúng số này thì code không sửa. */
export function yearNumbersIn(texts: Iterable<string>): Set<number> {
  const result = new Set<number>();
  for (const text of texts) {
    for (const match of text.matchAll(YEAR_NUMBERS)) result.add(parseYears(match[1]!));
  }
  return result;
}

// Số hoặc chỗ trống ([X], [số năm]) đứng trước "năm kinh nghiệm" / "năm làm việc" (có thể có "+"),
// hoặc chỗ trống tự mang nghĩa số năm: "[số năm] kinh nghiệm".
const YEARS_PHRASE: Record<Language, RegExp> = {
  vi: /(?:\[[^\]]*\]|\d+(?:[.,]\d+)?)(?:\s*\+)?\s*năm(?=\s+(?:kinh\s+nghiệm|làm\s+việc))|\[[^\]]*năm[^\]]*\](?=\s+(?:kinh\s+nghiệm|làm\s+việc))/giu,
  en: /(?:\[[^\]]*\]|\d+(?:\.\d+)?)(?:\s*\+)?\s*years?(?=\s+of\s+(?:[\w-]+\s+)?(?:experience|work))|\[[^\]]*years?[^\]]*\](?=\s+of\s+(?:[\w-]+\s+)?(?:experience|work))/giu,
};
const LEADING_NUMBER = /^\d+(?:[.,]\d+)?/u;

/**
 * Đặt đúng số năm kinh nghiệm của CV (`years`) vào câu. Cụm "… năm kinh nghiệm / làm việc" ĐẦU
 * TIÊN là tổng số năm (prompt yêu cầu câu đầu nêu số này):
 * - chỗ trống ("[X] năm", "[số năm] kinh nghiệm") hay số CV không hề ghi ("7 năm") → số của CV.
 * Các cụm sau thường nói về một mảng ("2 năm kinh nghiệm quản lý"), nên không đổi thành tổng:
 * - số CV có ghi "N năm" (`supported`) → giữ; số không có căn cứ → `[X]`; chỗ trống → giữ.
 * `years` null (CV không ghi số năm, cũng không có ngày làm việc): không điền số nào; số không có
 * căn cứ thành `[X]`, chỗ trống giữ nguyên cho người dùng tự điền.
 */
export function fixYearsOfExperience(
  text: string,
  years: number | null,
  language: Language,
  supported: ReadonlySet<number> = new Set(),
): { text: string; fixed: number } {
  const unit = language === 'vi' ? 'năm' : years === 1 ? 'year' : 'years';
  const total = years === null ? null : `${formatYears(years, language)} ${unit}`;
  const unknown = `[X] ${language === 'vi' ? 'năm' : 'years'}`;
  let fixed = 0;
  let first = true;
  const result = text.replace(YEARS_PHRASE[language], (match) => {
    const isFirst = first;
    first = false;
    const number = LEADING_NUMBER.exec(match)?.[0];
    let next: string;
    if (number !== undefined) {
      const value = parseYears(number);
      if (value === years) next = total!;
      else if (supported.has(value)) return match;
      else next = isFirst && total !== null ? total : unknown;
    } else {
      if (!isFirst || total === null) return match;
      next = total;
    }
    if (match === next) return match;
    fixed += 1;
    return next;
  });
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
