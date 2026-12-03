import type {
  EditorTabId,
  FluencyLevel,
  Gender,
  Language,
  SectionKey,
  SkillCategory,
  Template,
} from './enums.js';

/**
 * Tiêu đề các mục trong bản xem trước và PDF, theo ngôn ngữ CV (sửa lỗi e:
 * CV tiếng Anh phải có tiêu đề tiếng Anh).
 */
export const SECTION_LABELS: Record<Language, Record<SectionKey, string>> = {
  vi: {
    summary: 'MỤC TIÊU NGHỀ NGHIỆP',
    work: 'KINH NGHIỆM LÀM VIỆC',
    education: 'HỌC VẤN',
    skills: 'KỸ NĂNG',
    languages: 'NGOẠI NGỮ',
    certificates: 'CHỨNG CHỈ',
    awards: 'GIẢI THƯỞNG',
    projects: 'DỰ ÁN',
    activities: 'HOẠT ĐỘNG',
    interests: 'SỞ THÍCH',
  },
  en: {
    summary: 'CAREER OBJECTIVE',
    work: 'WORK EXPERIENCE',
    education: 'EDUCATION',
    skills: 'SKILLS',
    languages: 'LANGUAGES',
    certificates: 'CERTIFICATIONS',
    awards: 'AWARDS',
    projects: 'PROJECTS',
    activities: 'ACTIVITIES',
    interests: 'INTERESTS',
  },
};

export interface CvLabels {
  contact: string;
  present: string;
  dateOfBirth: string;
  gender: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  gpa: string;
  role: string;
  client: string;
  technologies: string;
  credentialId: string;
}

/** Nhãn phụ trong bản xem trước / PDF, theo ngôn ngữ CV. */
export const CV_LABELS: Record<Language, CvLabels> = {
  vi: {
    contact: 'LIÊN HỆ',
    present: 'Hiện tại',
    dateOfBirth: 'Ngày sinh',
    gender: 'Giới tính',
    email: 'Email',
    phone: 'Điện thoại',
    address: 'Địa chỉ',
    website: 'Website',
    gpa: 'GPA',
    role: 'Vai trò',
    client: 'Khách hàng',
    technologies: 'Công nghệ',
    credentialId: 'Mã chứng chỉ',
  },
  en: {
    contact: 'CONTACT',
    present: 'Present',
    dateOfBirth: 'Date of birth',
    gender: 'Gender',
    email: 'Email',
    phone: 'Phone',
    address: 'Address',
    website: 'Website',
    gpa: 'GPA',
    role: 'Role',
    client: 'Client',
    technologies: 'Technologies',
    credentialId: 'Credential ID',
  },
};

export const GENDER_LABELS: Record<Language, Record<Gender, string>> = {
  vi: { male: 'Nam', female: 'Nữ', other: 'Khác' },
  en: { male: 'Male', female: 'Female', other: 'Other' },
};

export const SKILL_CATEGORY_LABELS: Record<Language, Record<SkillCategory, string>> = {
  vi: {
    professional: 'Chuyên môn',
    tools: 'Công cụ',
    soft: 'Kỹ năng mềm',
    other: 'Khác',
  },
  en: {
    professional: 'Professional',
    tools: 'Tools',
    soft: 'Soft skills',
    other: 'Other',
  },
};

/** Trình độ ngoại ngữ theo ngôn ngữ CV. */
export const FLUENCY_LABELS: Record<Language, Record<FluencyLevel, string>> = {
  vi: {
    basic: 'Cơ bản',
    conversational: 'Giao tiếp',
    intermediate: 'Khá',
    fluent: 'Thành thạo',
    native: 'Bản ngữ',
  },
  en: {
    basic: 'Basic',
    conversational: 'Conversational',
    intermediate: 'Intermediate',
    fluent: 'Fluent',
    native: 'Native',
  },
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  vi: 'Tiếng Việt',
  en: 'English',
};

/** Các mẫu CV (nhãn giao diện, luôn tiếng Việt). */
export const TEMPLATE_OPTIONS: ReadonlyArray<{ id: Template; label: string; description: string }> =
  [
    {
      id: 'modern',
      label: 'Hiện đại',
      description: 'Bố cục 2 cột, cột bên trái tô màu cho liên hệ và kỹ năng.',
    },
    {
      id: 'professional',
      label: 'Chuyên nghiệp',
      description: 'Bố cục 1 cột trang nhã, tiêu đề mục có màu nhấn.',
    },
    {
      id: 'creative',
      label: 'Sáng tạo',
      description: 'Dải màu đầu trang, ảnh đại diện nổi bật, bố cục 2 cột.',
    },
    {
      id: 'ats',
      label: 'Tiêu chuẩn ATS',
      description: '1 cột chữ thuần, dễ đọc với hệ thống lọc hồ sơ tự động.',
    },
  ];

/**
 * Tab của trình soạn: một nguồn duy nhất, viết hoa chữ cái đầu đồng nhất
 * (sửa lỗi d: tab "chứng chỉ" từng bị viết thường).
 */
export const EDITOR_TABS: ReadonlyArray<{ id: EditorTabId; label: string }> = [
  { id: 'personal', label: 'Cá nhân' },
  { id: 'experience', label: 'Kinh nghiệm' },
  { id: 'education', label: 'Học vấn' },
  { id: 'skills', label: 'Kỹ năng' },
  { id: 'certificates', label: 'Chứng chỉ' },
  { id: 'awards', label: 'Giải thưởng' },
  { id: 'projects', label: 'Dự án' },
  { id: 'activities', label: 'Hoạt động' },
  { id: 'interests', label: 'Sở thích' },
  { id: 'preview', label: 'Xem trước' },
];
