/**
 * Bọc dữ liệu người dùng trong <user_data>…</user_data>. Thẻ user_data giả mạo bên trong
 * (để "thoát" khỏi khối dữ liệu) bị vô hiệu hóa bằng cách đổi dấu "<" thành "‹".
 */
export function userData(content: string): string {
  const safe = content.replace(/<(\/?\s*user_data\b)/gi, '‹$1');
  return `<user_data>\n${safe}\n</user_data>`;
}
