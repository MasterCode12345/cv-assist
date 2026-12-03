import { fieldPathToSection } from './field-path.js';
import { EDITOR_TABS } from './labels.js';

/*
 * Tên dễ hiểu (tiếng Việt, chữ của giao diện) cho một đường dẫn trường, để hiện cạnh việc cần sửa:
 * "basics.summary" → "Cá nhân · Mục tiêu nghề nghiệp"; "work.0.highlights.2" → "Kinh nghiệm 1 · Gạch đầu dòng 3".
 */

const FIELD_LABELS: Record<string, string> = {
  name: 'Tên',
  label: 'Chức danh',
  email: 'Email',
  phone: 'Số điện thoại',
  url: 'Website',
  summary: 'Mô tả',
  address: 'Địa chỉ',
  city: 'Tỉnh / Thành phố',
  position: 'Vị trí',
  location: 'Địa điểm',
  highlights: 'Gạch đầu dòng',
  institution: 'Trường',
  area: 'Chuyên ngành',
  studyType: 'Bằng cấp',
  score: 'Điểm',
  issuer: 'Đơn vị cấp',
  title: 'Tên',
  awarder: 'Đơn vị trao',
  role: 'Vai trò',
  entity: 'Khách hàng',
  description: 'Mô tả',
  keywords: 'Công nghệ',
  organization: 'Tổ chức',
  language: 'Ngoại ngữ',
  certificate: 'Chứng chỉ',
  startDate: 'Ngày bắt đầu',
  endDate: 'Ngày kết thúc',
  date: 'Thời gian',
  credentialId: 'Mã chứng chỉ',
};

/** Tên riêng theo mục (ví dụ `name` của Kinh nghiệm là tên công ty). */
const SECTION_FIELD_LABELS: Record<string, Record<string, string>> = {
  basics: { name: 'Họ và tên', summary: 'Mục tiêu nghề nghiệp' },
  work: { name: 'Công ty', summary: 'Mô tả công việc' },
  education: { summary: 'Ghi chú' },
  projects: { name: 'Tên dự án' },
  certificates: { name: 'Tên chứng chỉ' },
  awards: { title: 'Tên giải thưởng' },
};

/** Mục không trùng tên tab (Ngoại ngữ nằm trong tab Kỹ năng). */
const ROOT_LABELS: Record<string, string> = { languages: 'Ngoại ngữ' };

/** Mục mà mỗi phần tử chỉ có một ô: không cần ghi tên ô ("Kỹ năng 4", không phải "Kỹ năng 4 · Tên"). */
const SINGLE_FIELD_ROOTS = new Set(['skills', 'interests']);

export function describeFieldPath(path: string): string {
  const parts = path.split('.');
  const root = parts[0] ?? '';
  const tab =
    ROOT_LABELS[root] ?? EDITOR_TABS.find((t) => t.id === fieldPathToSection(path))?.label ?? '';
  const label = (key: string) => SECTION_FIELD_LABELS[root]?.[key] ?? FIELD_LABELS[key] ?? '';
  if (root === 'basics') {
    return [tab, label(parts.at(-1) ?? '') || 'Thông tin'].join(' · ');
  }
  const [, index, key, sub] = parts;
  const item = /^\d+$/.test(index ?? '') ? ` ${Number(index) + 1}` : '';
  const field = key && !SINGLE_FIELD_ROOTS.has(root) ? label(key) : '';
  const line = key === 'highlights' && sub ? ` ${Number(sub) + 1}` : '';
  return [`${tab}${item}`, field && `${field}${line}`].filter(Boolean).join(' · ');
}
