# Lịch sử thay đổi prompt

Mỗi lần đổi prompt: tăng `PROMPT_VERSION` trong `version.ts`, ghi một dòng ở đây, chạy `npm run prompts:lock`.

## 2026-12-03.2

- `/improve-text` translate: dịch luôn phần chữ trong placeholder nhưng giữ dấu [ ] (ví dụ [số năm] → [number of years]); các action khác vẫn giữ nguyên placeholder.
- Thêm prompt `/draft` (chức danh, 3 mục tiêu nghề nghiệp, kỹ năng, chứng chỉ; giọng văn theo mẫu CV), `/summary` (một đoạn, chỉ dùng dữ kiện trong CV rút gọn, 3 giọng văn) và `/rewrite-bullets` (3–6 gạch, động từ hành động + việc + kết quả, không bịa số).
- Quy tắc kỹ năng dùng chung tách ra `shared/skills-rules.ts` (nội dung không đổi).
- Code (không phải prompt): `/skills` và `/draft` lọc gợi ý trùng ngành/chuyên môn đã chọn; `/rewrite-bullets` và mục tiêu của `/draft` thay số mới bằng placeholder (`services/number-guard.ts`).

## 2026-12-03.1

- `/skills`: ưu tiên đúng tên công cụ, hệ thống, chuẩn mực mà tin tuyển dụng ở Việt Nam dùng (ví dụ kế toán: HTKK, eTax, Hóa đơn điện tử, MISA, Fast Accounting, Bravo, VAS) thay vì mô tả chung chung; cấm từ chỉ cấp độ và biến thể cùng một kỹ năng ("Excel" / "Excel nâng cao").
- `/improve-text`: nói rõ "đầu vào là đoạn văn thì trả về đoạn văn, không đổi thành gạch đầu dòng" (khi đo, gemini-3.5-flash-lite đã đổi một đoạn văn thành danh sách gạch đầu dòng).
- Cache `/skills` của phiên bản cũ tự hết hiệu lực (PROMPT_VERSION nằm trong khóa cache).
- Code (không phải prompt): lọc gợi ý gần trùng với kỹ năng đã có theo phần lõi của tên (`skillCore`).

## 2026-11-29.1

- Bản đầu tiên: quy tắc chung (mục 6 SPEC), `/skills`, `/improve-text` (fix, professional, shorten, translate).
