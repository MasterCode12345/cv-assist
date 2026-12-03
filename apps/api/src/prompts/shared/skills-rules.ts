import type { YearsBucket } from '@cv-assist/cv-schema';

/* Quy tắc dùng chung cho mọi prompt gợi ý kỹ năng (/skills, /draft). */

/** Mô tả cấp độ theo nhóm số năm (prompt /skills chỉ phụ thuộc vào nhóm, khớp với khóa cache). */
export const EXPERIENCE_LEVEL: Record<YearsBucket, string> = {
  none: 'no professional experience yet (student or fresh graduate)',
  lt1: 'less than 1 year of experience (entry level)',
  '1-2': '1–2 years of experience (junior)',
  '3-5': '3–5 years of experience (mid-level)',
  '6-10': '6–10 years of experience (senior)',
  '10+': 'more than 10 years of experience (expert or manager level)',
};

/** Dùng đúng tên công cụ/hệ thống mà tin tuyển dụng ở Việt Nam ghi. */
export const VIETNAM_MARKET_NAMES =
  'Use the exact names and terms that Vietnamese job postings use. Name the specific product, system or standard instead of describing it generically. Examples for accounting: "HTKK", "eTax", "Hóa đơn điện tử", "MISA", "Fast Accounting", "Bravo", "VAS" (write "HTKK" or "eTax", never "Hệ thống thuế điện tử"). Examples for marketing: "Facebook Ads", "Google Ads", "TikTok Ads", "Google Analytics 4". Examples for IT: "Git", "Jira", "Docker".';

/** Tên kỹ năng ngắn, không lặp tiền tố "Kỹ năng"/"Khả năng" (code cũng bỏ các tiền tố này). */
export const NO_GENERIC_PREFIX =
  'Write the skill itself, without generic prefixes or suffixes such as "Kỹ năng", "Khả năng", "Năng lực" or "skills" (write "Giải quyết vấn đề", not "Kỹ năng giải quyết vấn đề"; "Communication", not "Communication skills").';

/** Không thêm từ chỉ cấp độ, không liệt kê biến thể của cùng một kỹ năng. */
export const NO_LEVEL_WORDS =
  'Never add proficiency or level words ("nâng cao", "cơ bản", "thành thạo", "advanced", "basic"…) and never list two variants of the same skill (e.g. "Excel" and "Excel nâng cao"). A related but clearly different, more specialised skill is fine (e.g. "Excel" and "Power Query").';
