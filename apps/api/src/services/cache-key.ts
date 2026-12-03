import { yearsBucket, type Language } from '@cv-assist/cv-schema';
import { sha256Hex, stableStringify } from '../lib/hash.js';

/** Chuẩn hóa chuỗi trước khi đưa vào khóa: NFC, chữ thường, gộp khoảng trắng. */
export function normalizeKeyText(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase('vi').trim().replace(/\s+/g, ' ');
}

export interface SkillsCacheInput {
  industry: string;
  specialization: string;
  yearsOfExperience: number;
  language: Language;
}

export interface CacheModelContext {
  promptVersion: string;
  provider: string;
  model: string;
}

/**
 * Khóa cache gợi ý kỹ năng = ngành + chuyên môn + nhóm số năm + ngôn ngữ + PROMPT_VERSION (+ model).
 * Không có existingSkills: phần đó được lọc sau khi lấy từ cache.
 * `params` lưu vào cv_ai_cache để dễ thống kê; không chứa thông tin cá nhân.
 */
export function skillsCacheKey(
  input: SkillsCacheInput,
  context: CacheModelContext,
): { key: string; params: Record<string, string> } {
  const params = {
    feature: 'skills',
    industry: normalizeKeyText(input.industry),
    specialization: normalizeKeyText(input.specialization),
    years: yearsBucket(input.yearsOfExperience),
    language: input.language,
    promptVersion: context.promptVersion,
    provider: context.provider,
    model: context.model,
  };
  return { key: sha256Hex(stableStringify(params)), params };
}
