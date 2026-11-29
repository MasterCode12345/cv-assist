import type { Language } from './enums.js';
import { CV_LABELS } from './labels.js';

const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Hiển thị PartialDate theo ngôn ngữ CV.
 * vi: "2021" · "03/2021" · "05/03/2021"; en: "2021" · "Mar 2021" · "05 Mar 2021".
 * Chuỗi không đúng định dạng thì giữ nguyên.
 */
export function formatPartialDate(value: string, language: Language): string {
  const trimmed = value.trim();
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(trimmed);
  if (!match) return trimmed;
  const year = match[1] ?? '';
  const month = match[2];
  const day = match[3];
  if (!month) return year;
  if (language === 'vi') return day ? `${day}/${month}/${year}` : `${month}/${year}`;
  const monthName = EN_MONTHS[Number(month) - 1] ?? month;
  return day ? `${day} ${monthName} ${year}` : `${monthName} ${year}`;
}

export interface DateRange {
  startDate: string;
  endDate: string;
  isCurrent?: boolean;
}

/** "03/2021 – Hiện tại", "Mar 2021 – Jun 2023"… Trả về '' nếu không có ngày nào. */
export function formatDateRange(range: DateRange, language: Language): string {
  const start = formatPartialDate(range.startDate, language);
  const end = range.isCurrent
    ? CV_LABELS[language].present
    : formatPartialDate(range.endDate, language);
  if (start && end) return `${start} – ${end}`;
  return start || end;
}
