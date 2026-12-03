import { z } from 'zod';
import {
  FLUENCY_LEVELS,
  GENDERS,
  LANGUAGES,
  SKILL_CATEGORIES,
  SKILL_LEVELS,
  TEMPLATES,
} from './enums.js';
import { LIMITS } from './limits.js';
import {
  FullDateSchema,
  HighlightsSchema,
  IdSchema,
  PartialDateSchema,
  requiredText,
  text,
} from './primitives.js';

/*
 * Schema CV của cv-assist. Tên trường theo JSON Resume (https://jsonresume.org/schema) khi có
 * trường tương đương; trường mở rộng được ghi chú "mở rộng". Xem docs/cv-assist/PLAN.md §3.
 *
 * Đây là schema của BẢN NHÁP: mọi trường chữ đều được phép rỗng. Tính đầy đủ/hợp lệ do /review chấm.
 */

export const ProfileSchema = z.object({
  id: IdSchema,
  network: text(50),
  url: text(LIMITS.url),
});

export const LocationSchema = z.object({
  address: text(LIMITS.address),
  city: text(LIMITS.city),
  countryCode: z.string().max(2).default('VN'),
});

/** Tab Cá nhân (JSON Resume: basics). */
export const BasicsSchema = z.object({
  /** Họ và tên */
  name: text(LIMITS.shortText),
  /** Chức danh */
  label: text(LIMITS.shortText),
  /** Ngày sinh (mở rộng). Không bao giờ gửi cho LLM. */
  dateOfBirth: FullDateSchema,
  /** Giới tính (mở rộng). Không bao giờ gửi cho LLM. */
  gender: z.enum(GENDERS).nullable().default(null),
  email: text(LIMITS.email),
  /** Lưu dạng E.164 (+84…) sau khi chuẩn hóa; bản nháp có thể chứa chuỗi người dùng gõ. */
  phone: text(LIMITS.phone),
  location: LocationSchema.prefault({}),
  /** Ảnh đại diện: URL hoặc data URL. Không bao giờ gửi cho LLM. */
  image: text(LIMITS.imageDataUrl),
  /** Mục tiêu nghề nghiệp */
  summary: text(LIMITS.summary),
  url: text(LIMITS.url),
  profiles: z.array(ProfileSchema).max(LIMITS.items.profiles).default([]),
});

/** Tab Kinh nghiệm (JSON Resume: work). */
export const WorkSchema = z.object({
  id: IdSchema,
  /** Công ty */
  name: text(LIMITS.mediumText),
  /** Vị trí */
  position: text(LIMITS.mediumText),
  location: text(LIMITS.city),
  startDate: PartialDateSchema,
  endDate: PartialDateSchema,
  /** Đang làm ở đây (mở rộng) */
  isCurrent: z.boolean().default(false),
  /** Mô tả tự do */
  summary: text(LIMITS.description),
  /** Gạch đầu dòng */
  highlights: HighlightsSchema,
  url: text(LIMITS.url),
});

/** Tab Học vấn (JSON Resume: education). */
export const EducationSchema = z.object({
  id: IdSchema,
  /** Trường */
  institution: text(LIMITS.mediumText),
  /** Chuyên ngành */
  area: text(LIMITS.mediumText),
  /** Bằng cấp / hệ đào tạo */
  studyType: text(LIMITS.shortText),
  startDate: PartialDateSchema,
  endDate: PartialDateSchema,
  isCurrent: z.boolean().default(false),
  /** GPA, ví dụ "3.6/4" */
  score: text(LIMITS.score),
  summary: text(LIMITS.description),
});

/** Tab Kỹ năng. Danh sách phẳng có category (JSON Resume nhóm theo name/keywords). */
export const SkillSchema = z.object({
  id: IdSchema,
  name: requiredText(LIMITS.skillName),
  category: z.enum(SKILL_CATEGORIES).default('professional'),
  level: z.enum(SKILL_LEVELS).nullable().default(null),
});

/** Khối Ngoại ngữ trong tab Kỹ năng (JSON Resume: languages). */
export const LanguageItemSchema = z.object({
  id: IdSchema,
  /** Tên ngoại ngữ, ví dụ "Tiếng Anh" / "English". */
  language: text(LIMITS.languageName),
  /** Trình độ: Cơ bản, Giao tiếp, Khá, Thành thạo, Bản ngữ; null = chưa chọn. */
  fluency: z.enum(FLUENCY_LEVELS).nullable().default(null),
  /** Chứng chỉ kèm điểm (mở rộng), ví dụ "IELTS 7.0", "TOEIC 850", "JLPT N2". */
  certificate: text(LIMITS.languageCertificate),
});

/** Tab Chứng chỉ (JSON Resume: certificates). */
export const CertificateSchema = z.object({
  id: IdSchema,
  name: text(LIMITS.mediumText),
  issuer: text(LIMITS.mediumText),
  date: PartialDateSchema,
  url: text(LIMITS.url),
  /** Mã chứng chỉ (mở rộng) */
  credentialId: text(LIMITS.credentialId),
});

/** Tab Giải thưởng (JSON Resume: awards). */
export const AwardSchema = z.object({
  id: IdSchema,
  title: text(LIMITS.mediumText),
  awarder: text(LIMITS.mediumText),
  date: PartialDateSchema,
  summary: text(LIMITS.description),
});

/** Tab Dự án (JSON Resume: projects). */
export const ProjectSchema = z.object({
  id: IdSchema,
  name: text(LIMITS.mediumText),
  /** Vai trò (mở rộng; JSON Resume có roles[]) */
  role: text(LIMITS.shortText),
  /** Khách hàng / tổ chức */
  entity: text(LIMITS.mediumText),
  startDate: PartialDateSchema,
  endDate: PartialDateSchema,
  isCurrent: z.boolean().default(false),
  description: text(LIMITS.description),
  highlights: HighlightsSchema,
  /** Công nghệ sử dụng */
  keywords: z.array(z.string().max(LIMITS.keyword)).max(LIMITS.keywordsPerItem).default([]),
  url: text(LIMITS.url),
});

/** Tab Hoạt động (JSON Resume: volunteer). */
export const ActivitySchema = z.object({
  id: IdSchema,
  organization: text(LIMITS.mediumText),
  /** Vai trò */
  position: text(LIMITS.mediumText),
  startDate: PartialDateSchema,
  endDate: PartialDateSchema,
  isCurrent: z.boolean().default(false),
  summary: text(LIMITS.description),
  highlights: HighlightsSchema,
});

/** Tab Sở thích (JSON Resume: interests). */
export const InterestSchema = z.object({
  id: IdSchema,
  name: requiredText(LIMITS.skillName),
});

/** Định hướng chọn ở màn "AI hỗ trợ tạo CV" (mở rộng). */
export const TargetSchema = z.object({
  /** Ngành nghề */
  industry: text(LIMITS.shortText),
  /** Chuyên môn */
  specialization: text(LIMITS.shortText),
  /** Số năm kinh nghiệm; null = chưa chọn. */
  yearsOfExperience: z
    .number()
    .min(0)
    .max(LIMITS.yearsOfExperienceMax)
    .multipleOf(0.5)
    .nullable()
    .default(null),
});

export const CvSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  /** Ngôn ngữ nội dung CV (mở rộng). */
  language: z.enum(LANGUAGES).default('vi'),
  /** Mẫu CV (mở rộng). */
  template: z.enum(TEMPLATES).default('modern'),
  target: TargetSchema.prefault({}),
  basics: BasicsSchema.prefault({}),
  work: z.array(WorkSchema).max(LIMITS.items.work).default([]),
  education: z.array(EducationSchema).max(LIMITS.items.education).default([]),
  skills: z.array(SkillSchema).max(LIMITS.items.skills).default([]),
  languages: z.array(LanguageItemSchema).max(LIMITS.items.languages).default([]),
  certificates: z.array(CertificateSchema).max(LIMITS.items.certificates).default([]),
  awards: z.array(AwardSchema).max(LIMITS.items.awards).default([]),
  projects: z.array(ProjectSchema).max(LIMITS.items.projects).default([]),
  activities: z.array(ActivitySchema).max(LIMITS.items.activities).default([]),
  interests: z.array(InterestSchema).max(LIMITS.items.interests).default([]),
});

export type Cv = z.output<typeof CvSchema>;
export type CvInput = z.input<typeof CvSchema>;
export type Basics = z.output<typeof BasicsSchema>;
export type Location = z.output<typeof LocationSchema>;
export type Profile = z.output<typeof ProfileSchema>;
export type Work = z.output<typeof WorkSchema>;
export type Education = z.output<typeof EducationSchema>;
export type Skill = z.output<typeof SkillSchema>;
export type LanguageItem = z.output<typeof LanguageItemSchema>;
export type Certificate = z.output<typeof CertificateSchema>;
export type Award = z.output<typeof AwardSchema>;
export type Project = z.output<typeof ProjectSchema>;
export type Activity = z.output<typeof ActivitySchema>;
export type Interest = z.output<typeof InterestSchema>;
export type Target = z.output<typeof TargetSchema>;

/** Các mục dạng danh sách trong CV, cùng schema phần tử tương ứng. */
export const LIST_SECTION_SCHEMAS = {
  work: WorkSchema,
  education: EducationSchema,
  skills: SkillSchema,
  languages: LanguageItemSchema,
  certificates: CertificateSchema,
  awards: AwardSchema,
  projects: ProjectSchema,
  activities: ActivitySchema,
  interests: InterestSchema,
} as const;
export type ListSectionKey = keyof typeof LIST_SECTION_SCHEMAS;
