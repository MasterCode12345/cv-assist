/**
 * Bỏ dấu tiếng Việt và hạ chữ thường để so sánh "không phân biệt hoa thường và dấu"
 * ("Kế toán tổng hợp" ≈ "ke toan tong hop"). Chỉ dùng để so sánh, không dùng để hiển thị.
 */
export function foldDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi')
    .replace(/\s+/g, ' ')
    .trim();
}
