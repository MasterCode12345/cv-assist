import { newId } from './factory.js';

/*
 * Nâng cấp dữ liệu CV cũ trước khi validate bằng CvSchema.
 * Phase 2 bỏ nhóm kỹ năng "language": các kỹ năng thuộc nhóm này được chuyển sang mục
 * languages[] (tên giữ nguyên, trình độ để trống cho người dùng chọn lại).
 * Dùng khi đọc dữ liệu đã lưu (bản nháp) hoặc nhận từ hệ thống khác.
 */
export function upgradeLegacyCv(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const cv = raw as Record<string, unknown>;
  if (!Array.isArray(cv.skills)) return raw;

  const legacy = cv.skills.filter(
    (s): s is Record<string, unknown> =>
      typeof s === 'object' && s !== null && (s as Record<string, unknown>).category === 'language',
  );
  if (legacy.length === 0) return raw;

  const languages = Array.isArray(cv.languages) ? [...cv.languages] : [];
  for (const skill of legacy) {
    languages.push({
      id: typeof skill.id === 'string' ? skill.id : newId(),
      language: typeof skill.name === 'string' ? skill.name : '',
      fluency: null,
      certificate: '',
    });
  }
  return {
    ...cv,
    skills: cv.skills.filter((s) => !legacy.includes(s as Record<string, unknown>)),
    languages,
  };
}
