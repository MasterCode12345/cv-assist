/**
 * Nhóm số năm kinh nghiệm, khớp các lựa chọn "Năm kinh nghiệm" trên giao diện.
 * Dùng cho khóa cache gợi ý kỹ năng và cho prompt (để kết quả chỉ phụ thuộc vào nhóm).
 */
export const YEARS_BUCKETS = ['none', 'lt1', '1-2', '3-5', '6-10', '10+'] as const;
export type YearsBucket = (typeof YEARS_BUCKETS)[number];

export function yearsBucket(years: number): YearsBucket {
  if (years <= 0) return 'none';
  if (years < 1) return 'lt1';
  if (years < 3) return '1-2';
  if (years < 6) return '3-5';
  if (years <= 10) return '6-10';
  return '10+';
}
