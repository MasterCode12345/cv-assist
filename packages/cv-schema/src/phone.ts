import type { Language } from './enums.js';

/**
 * Trả về phần số quốc gia (không có 0 đầu, không có +84) của một số điện thoại Việt Nam,
 * hoặc null nếu không nhận ra.
 * - Di động: 9 chữ số, bắt đầu bằng 3, 5, 7, 8, 9 (ví dụ 0912 345 678).
 * - Cố định: 10 chữ số, bắt đầu bằng 2 (ví dụ 024 3812 3456).
 */
export function toVnNationalNumber(value: string): string | null {
  const compact = value.trim().replace(/[\s.\-()]/g, '');
  let rest: string;
  if (compact.startsWith('+84')) rest = compact.slice(3);
  else if (compact.startsWith('0084')) rest = compact.slice(4);
  else if (compact.startsWith('84') && (compact.length === 11 || compact.length === 12))
    rest = compact.slice(2);
  else if (compact.startsWith('0')) rest = compact.slice(1);
  else return null;

  // "+84 0912…" (thừa số 0 sau mã quốc gia) vẫn khá phổ biến
  if (rest.startsWith('0')) rest = rest.slice(1);
  if (!/^\d+$/.test(rest)) return null;
  if (rest.length === 9 && /^[35789]/.test(rest)) return rest;
  if (rest.length === 10 && rest.startsWith('2')) return rest;
  return null;
}

/** Chuẩn hóa về E.164 (+84…). Trả về null nếu không phải số Việt Nam hợp lệ. */
export function normalizePhoneVN(value: string): string | null {
  const national = toVnNationalNumber(value);
  return national ? `+84${national}` : null;
}

/**
 * Định dạng số điện thoại để hiển thị theo ngôn ngữ CV:
 * vi → "0912 345 678", en → "+84 912 345 678". Số không nhận ra thì giữ nguyên.
 */
export function formatPhone(value: string, language: Language): string {
  const national = toVnNationalNumber(value);
  if (!national) return value.trim();
  const groups =
    national.length === 9
      ? [national.slice(0, 3), national.slice(3, 6), national.slice(6)]
      : [national.slice(0, 2), national.slice(2, 6), national.slice(6)];
  const [first, ...others] = groups;
  return language === 'vi'
    ? [`0${first}`, ...others].join(' ')
    : ['+84', first, ...others].join(' ');
}
