/**
 * Phiên bản bộ prompt. Lưu cùng mỗi dòng cv_ai_requests và nằm trong khóa cache.
 * Đổi BẤT KỲ prompt nào (kể cả mô tả trong schema đầu ra) thì phải tăng giá trị này,
 * ghi vào CHANGELOG.md rồi chạy `npm run prompts:lock`. Test sẽ báo nếu quên.
 */
export const PROMPT_VERSION = '2026-12-03.1';
