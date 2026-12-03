# Lịch sử thay đổi prompt

Mỗi lần đổi prompt: tăng `PROMPT_VERSION` trong `version.ts`, ghi một dòng ở đây, chạy `npm run prompts:lock`.

## 2026-12-03.1

- `/skills`: ưu tiên đúng tên công cụ, hệ thống, chuẩn mực mà tin tuyển dụng ở Việt Nam dùng (ví dụ kế toán: HTKK, eTax, Hóa đơn điện tử, MISA, Fast Accounting, Bravo, VAS) thay vì mô tả chung chung; cấm từ chỉ cấp độ và biến thể cùng một kỹ năng ("Excel" / "Excel nâng cao").
- `/improve-text`: nói rõ "đầu vào là đoạn văn thì trả về đoạn văn, không đổi thành gạch đầu dòng" (khi đo, gemini-3.5-flash-lite đã đổi một đoạn văn thành danh sách gạch đầu dòng).
- Cache `/skills` của phiên bản cũ tự hết hiệu lực (PROMPT_VERSION nằm trong khóa cache).
- Code (không phải prompt): lọc gợi ý gần trùng với kỹ năng đã có theo phần lõi của tên (`skillCore`).

## 2026-11-29.1

- Bản đầu tiên: quy tắc chung (mục 6 SPEC), `/skills`, `/improve-text` (fix, professional, shorten, translate).
