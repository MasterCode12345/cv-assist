import type { Language } from './enums.js';

/*
 * Tên các ngoại ngữ phổ biến, có sẵn tên tiếng Việt và tiếng Anh.
 * Dùng cho: gợi ý ở ô Ngoại ngữ, hiện đúng tên theo ngôn ngữ CV (CV tiếng Anh ghi "English",
 * không ghi "Tiếng Anh"), nhận ra tên trong CV bóc tách và dữ liệu cũ đã lưu.
 * Tên người dùng gõ tự do mà không có trong danh sách thì giữ nguyên.
 */

export interface CommonLanguage {
  id: string;
  /** Tên hiển thị theo ngôn ngữ của CV. */
  name: Record<Language, string>;
  /** Các cách hay ghi khác (đã bỏ dấu, bỏ "tiếng", viết thường); tên vi/en đã tự tính, không cần ghi lại. */
  aliases: readonly string[];
}

export const COMMON_LANGUAGES: readonly CommonLanguage[] = [
  { id: 'english', name: { vi: 'Tiếng Anh', en: 'English' }, aliases: [] },
  { id: 'japanese', name: { vi: 'Tiếng Nhật', en: 'Japanese' }, aliases: ['nhat ban'] },
  { id: 'korean', name: { vi: 'Tiếng Hàn', en: 'Korean' }, aliases: ['han quoc'] },
  {
    id: 'chinese',
    name: { vi: 'Tiếng Trung', en: 'Chinese' },
    aliases: ['trung quoc', 'hoa', 'quan thoai', 'pho thong', 'mandarin', 'mandarin chinese'],
  },
  { id: 'french', name: { vi: 'Tiếng Pháp', en: 'French' }, aliases: [] },
  { id: 'german', name: { vi: 'Tiếng Đức', en: 'German' }, aliases: [] },
  { id: 'spanish', name: { vi: 'Tiếng Tây Ban Nha', en: 'Spanish' }, aliases: [] },
  { id: 'russian', name: { vi: 'Tiếng Nga', en: 'Russian' }, aliases: [] },
  { id: 'thai', name: { vi: 'Tiếng Thái', en: 'Thai' }, aliases: ['thai lan'] },
  { id: 'italian', name: { vi: 'Tiếng Ý', en: 'Italian' }, aliases: ['italia'] },
  { id: 'portuguese', name: { vi: 'Tiếng Bồ Đào Nha', en: 'Portuguese' }, aliases: [] },
  { id: 'vietnamese', name: { vi: 'Tiếng Việt', en: 'Vietnamese' }, aliases: ['viet nam'] },
];

/** Viết thường, bỏ dấu, bỏ "tiếng"/"ngôn ngữ" ở đầu và "language" ở cuối: "Tiếng Đức" → "duc". */
export function foldLanguageName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:tieng|ngon ngu)\s+/, '')
    .replace(/\s+language$/, '')
    .trim();
}

const BY_FOLDED = new Map<string, CommonLanguage>();
for (const language of COMMON_LANGUAGES) {
  for (const key of [language.name.vi, language.name.en, ...language.aliases]) {
    BY_FOLDED.set(foldLanguageName(key), language);
  }
}

/** "Tiếng Anh", "tieng anh", "Anh", "English", "english language" → mục English; không nhận ra thì null. */
export function findCommonLanguage(name: string): CommonLanguage | null {
  const folded = foldLanguageName(name);
  return folded ? (BY_FOLDED.get(folded) ?? null) : null;
}

/**
 * Tên ngoại ngữ để hiện trên CV: tên phổ biến thì đổi theo ngôn ngữ CV ("Tiếng Anh" → "English"
 * khi CV tiếng Anh); tên gõ tự do thì giữ nguyên như người dùng gõ.
 */
export function languageDisplayName(name: string, cvLanguage: Language): string {
  return findCommonLanguage(name)?.name[cvLanguage] ?? name;
}
