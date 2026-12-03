import { describe, expect, it } from 'vitest';
import {
  COMMON_LANGUAGES,
  addLanguageCertificate,
  createListItem,
  findCommonLanguage,
  foldLanguageName,
  languageDisplayName,
} from '../src/index.js';

describe('tên ngoại ngữ phổ biến', () => {
  it('mỗi ngoại ngữ có tên tiếng Việt và tiếng Anh, mã không trùng', () => {
    const ids = COMMON_LANGUAGES.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of COMMON_LANGUAGES) {
      expect(l.name.vi).toMatch(/^Tiếng /);
      expect(l.name.en).toMatch(/^[A-Z][a-z]+$/);
    }
    for (const id of ['english', 'japanese', 'korean', 'chinese', 'french', 'german']) {
      expect(ids).toContain(id);
    }
  });

  it('bỏ dấu, bỏ "tiếng"/"language", không phân biệt hoa thường', () => {
    expect(foldLanguageName('  Tiếng   Đức ')).toBe('duc');
    expect(foldLanguageName('English language')).toBe('english');
    expect(foldLanguageName('TIẾNG NHẬT')).toBe('nhat');
  });

  it.each([
    ['Tiếng Anh', 'english'],
    ['tiếng anh', 'english'],
    ['Anh', 'english'],
    ['English', 'english'],
    ['tieng anh', 'english'],
    ['Tiếng Nhật', 'japanese'],
    ['Japanese', 'japanese'],
    ['Hàn Quốc', 'korean'],
    ['Tiếng Hoa', 'chinese'],
    ['Mandarin', 'chinese'],
    ['Tiếng Trung', 'chinese'],
    ['Đức', 'german'],
  ])('nhận ra "%s"', (name, id) => {
    expect(findCommonLanguage(name)?.id).toBe(id);
  });

  it('tên lạ hoặc trống thì không nhận', () => {
    expect(findCommonLanguage('Tiếng Ê Đê')).toBeNull();
    expect(findCommonLanguage('')).toBeNull();
    expect(findCommonLanguage('Tiếng')).toBeNull();
  });

  it('hiện theo ngôn ngữ CV; tên gõ tự do giữ nguyên', () => {
    expect(languageDisplayName('Tiếng Anh', 'en')).toBe('English');
    expect(languageDisplayName('Anh', 'en')).toBe('English');
    expect(languageDisplayName('English', 'vi')).toBe('Tiếng Anh');
    expect(languageDisplayName('japanese', 'vi')).toBe('Tiếng Nhật');
    expect(languageDisplayName('Tiếng Hàn', 'vi')).toBe('Tiếng Hàn');
    expect(languageDisplayName('Tiếng Ê Đê', 'en')).toBe('Tiếng Ê Đê');
    expect(languageDisplayName('Klingon', 'vi')).toBe('Klingon');
  });

  it('chứng chỉ ngoại ngữ ghép đúng dòng dù dòng ghi "Anh" hay "English"', () => {
    for (const language of ['Anh', 'English', 'tiếng anh']) {
      const row = createListItem('languages', { language });
      const result = addLanguageCertificate([row], 'IELTS 7.0', 'vi');
      expect(result).toHaveLength(1);
      expect(result[0]?.certificate).toBe('IELTS 7.0');
    }
    const hoa = createListItem('languages', { language: 'Tiếng Hoa' });
    expect(addLanguageCertificate([hoa], 'HSK 4', 'vi')[0]?.certificate).toBe('HSK 4');
  });
});
