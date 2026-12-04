/** Việt Nam dùng UTC+7 quanh năm (không có giờ mùa hè). */
export const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDate(at: Date): string {
  return vnDateFormatter.format(at);
}

/** Thời điểm 00:00 của ngày hôm sau theo giờ Việt Nam (lúc hạn mức được làm mới). */
export function nextVnMidnight(at: Date): Date {
  const [year, month, day] = vnDate(at).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + 1) - VN_OFFSET_MS);
}

/** Thời điểm 00:00 (giờ Việt Nam) của ngày `day` (YYYY-MM-DD). */
export function vnDayStart(day: string): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date) - VN_OFFSET_MS);
}

/** Cộng `days` ngày vào `day` (YYYY-MM-DD), trả YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}
