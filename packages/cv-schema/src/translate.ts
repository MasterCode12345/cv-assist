import { TRANSLATE_MAX_CHARS, type TranslateItem } from './api/translate.js';
import type { Cv } from './cv.js';
import type { Language } from './enums.js';
import { getAtPath, setAtPath } from './field-path.js';
import { LIMITS } from './limits.js';
import { fieldPathToParseSection, type ParseSection } from './parse-apply.js';
import { clearTextLanguage } from './review/review.js';

/*
 * Dịch toàn bộ CV: chọn ô cần dịch và áp bản dịch người dùng đã duyệt.
 * Không dịch (không gửi cho model): họ tên, liên hệ, địa chỉ, ngày tháng, tên công ty, trường,
 * tổ chức, đơn vị cấp, từ khóa dự án, mục Ngoại ngữ (tên ngoại ngữ tự đổi theo ngôn ngữ CV).
 */

/** Các ô được dịch (dạng mẫu đường dẫn; `#` là chỉ số phần tử) và độ dài tối đa của ô. */
const TRANSLATABLE: ReadonlyArray<readonly [string, number]> = [
  ['basics.label', LIMITS.shortText],
  ['basics.summary', LIMITS.summary],
  ['work.#.position', LIMITS.mediumText],
  ['work.#.summary', LIMITS.description],
  ['work.#.highlights.#', LIMITS.highlight],
  ['education.#.area', LIMITS.mediumText],
  ['education.#.studyType', LIMITS.shortText],
  ['education.#.summary', LIMITS.description],
  ['skills.#.name', LIMITS.skillName],
  ['certificates.#.name', LIMITS.mediumText],
  ['awards.#.title', LIMITS.mediumText],
  ['awards.#.summary', LIMITS.description],
  ['projects.#.name', LIMITS.mediumText],
  ['projects.#.role', LIMITS.shortText],
  ['projects.#.description', LIMITS.description],
  ['projects.#.highlights.#', LIMITS.highlight],
  ['activities.#.position', LIMITS.mediumText],
  ['activities.#.summary', LIMITS.description],
  ['activities.#.highlights.#', LIMITS.highlight],
  ['interests.#.name', LIMITS.skillName],
];

const TRANSLATABLE_PATTERNS = TRANSLATABLE.map(
  ([pattern, max]) =>
    [new RegExp(`^${pattern.replace(/\./g, '\\.').replace(/#/g, '\\d+')}$`), max] as const,
);

/** Độ dài tối đa của ô được dịch; null nếu ô không thuộc phần được dịch. */
export function translatableMaxLength(path: string): number | null {
  return TRANSLATABLE_PATTERNS.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}

/** Ô này có thuộc phần được dịch không ("work.0.highlights.1" có; "work.0.name" không). */
export const isTranslatableField = (path: string): boolean => translatableMaxLength(path) !== null;

export interface TranslatableField {
  field: string;
  text: string;
}

/**
 * Các ô cần dịch sang `to`, theo thứ tự trong CV. Bỏ ô trống và ô đã rõ là viết bằng ngôn ngữ đích
 * (đoạn đủ dài để nhận ra); ô ngắn (kỹ năng, chức danh) vẫn gửi, model giữ nguyên nếu đã đúng.
 */
export function collectTranslatableFields(cv: Cv, to: Language): TranslatableField[] {
  const fields: TranslatableField[] = [];
  const visit = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      const text = value.trim();
      if (text && isTranslatableField(path) && clearTextLanguage(text) !== to) {
        fields.push({ field: path, text: value });
      }
    } else if (Array.isArray(value)) value.forEach((item, i) => visit(item, `${path}.${i}`));
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (key !== 'id') visit(child, path ? `${path}.${key}` : key);
      }
    }
  };
  visit({ basics: cv.basics }, '');
  for (const key of [
    'work',
    'education',
    'skills',
    'certificates',
    'awards',
    'projects',
    'activities',
    'interests',
  ] as const) {
    visit(cv[key], key);
  }
  return fields;
}

/** Tổng số ký tự nội dung sẽ gửi đi dịch. */
export const translatableLength = (fields: readonly TranslatableField[]): number =>
  fields.reduce((sum, f) => sum + f.text.length, 0);

/** Có thể dịch một lần không (để giao diện báo trước khi gửi). */
export const fitsOneTranslation = (fields: readonly TranslatableField[]): boolean =>
  translatableLength(fields) <= TRANSLATE_MAX_CHARS;

/**
 * Áp bản dịch người dùng đã duyệt: chỉ các ô đã dịch (`translated`) thuộc các mục được chọn, và
 * chỉ khi nội dung ô vẫn y như lúc gửi đi dịch (người dùng sửa ô trong lúc chờ thì giữ bản đã sửa).
 * Đặt ngôn ngữ CV thành `to`.
 */
export function applyTranslation(
  cv: Cv,
  items: readonly TranslateItem[],
  options: { to: Language; sections: ReadonlySet<ParseSection> },
): { cv: Cv; applied: number } {
  let next: Cv = { ...cv, language: options.to };
  let applied = 0;
  for (const item of items) {
    const section = fieldPathToParseSection(item.field);
    if (item.status !== 'translated' || !section || !options.sections.has(section)) continue;
    if (!isTranslatableField(item.field) || getAtPath(next, item.field) !== item.original) continue;
    next = setAtPath(next, item.field, item.translated);
    applied += 1;
  }
  return { cv: next, applied };
}
