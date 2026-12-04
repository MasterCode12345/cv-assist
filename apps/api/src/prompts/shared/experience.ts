import { yearsBucketText, type YearsBucket } from '@cv-assist/cv-schema';

/**
 * Dòng số năm kinh nghiệm cho model khi chỉ có nhóm năm chọn ở định hướng: luôn là khoảng bằng chữ
 * ("3–5 years"), không bao giờ là số đại diện của nhóm (3).
 */
export function experienceRangeLine(bucket: YearsBucket): string {
  if (bucket === 'none') return 'none yet (student or fresh graduate)';
  return `${yearsBucketText(bucket, 'en')} (a range chosen by the candidate; the exact number is not known)`;
}

/** Quy tắc cho câu do AI viết khi số năm kinh nghiệm chỉ là một khoảng. */
export const EXPERIENCE_RANGE_RULE =
  'When the years of experience are a range chosen by the candidate (e.g. "3–5 years"), the exact number is not known: if you mention them, write the range exactly as given (in Vietnamese "3–5 năm kinh nghiệm", in English "3–5 years of experience"); never state one specific number of years (no number from inside or at the edge of the range on its own) and never write a placeholder such as [X] for it. If the experience is "none yet", do not mention years of experience.';
