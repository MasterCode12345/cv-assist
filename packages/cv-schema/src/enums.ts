/** Ngôn ngữ của nội dung CV: quyết định tiêu đề mục và ngôn ngữ đầu ra của AI. */
export const LANGUAGES = ['vi', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Mẫu CV: Hiện đại, Chuyên nghiệp, Sáng tạo, Tiêu chuẩn ATS. */
export const TEMPLATES = ['modern', 'professional', 'creative', 'ats'] as const;
export type Template = (typeof TEMPLATES)[number];

export const GENDERS = ['male', 'female', 'other'] as const;
export type Gender = (typeof GENDERS)[number];

/**
 * Nhóm kỹ năng. AI chỉ gợi ý 3 nhóm đầu; `other` do người dùng tự nhập.
 * Ngoại ngữ không còn là một nhóm kỹ năng mà là mục riêng `languages[]` (xem legacy.ts).
 */
export const SKILL_CATEGORIES = ['professional', 'tools', 'soft', 'other'] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const SKILL_LEVELS = ['basic', 'intermediate', 'advanced', 'expert'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

/** Trình độ ngoại ngữ: Cơ bản, Giao tiếp, Khá, Thành thạo, Bản ngữ. */
export const FLUENCY_LEVELS = [
  'basic',
  'conversational',
  'intermediate',
  'fluent',
  'native',
] as const;
export type FluencyLevel = (typeof FLUENCY_LEVELS)[number];

/** Các mục nội dung xuất hiện trong bản xem trước / PDF. */
export const SECTION_KEYS = [
  'summary',
  'work',
  'education',
  'skills',
  'languages',
  'certificates',
  'awards',
  'projects',
  'activities',
  'interests',
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

/** Các tab của trình soạn CV, theo đúng thứ tự trên giao diện. */
export const EDITOR_TAB_IDS = [
  'personal',
  'experience',
  'education',
  'skills',
  'certificates',
  'awards',
  'projects',
  'activities',
  'interests',
  'preview',
] as const;
export type EditorTabId = (typeof EDITOR_TAB_IDS)[number];
