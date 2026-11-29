# cv-assist: hướng dẫn tích hợp cho vnejob

> **Trạng thái:** bản khung, viết ở Phase 0. Tài liệu được bổ sung sau mỗi phase và hoàn chỉnh ở Phase 5.
> Thiết kế chi tiết nằm trong [PLAN.md](PLAN.md); tài liệu OpenAPI sẽ có từ Phase 1.

## 1. Quy định dữ liệu CV (bắt buộc)

- API key của nhà cung cấp LLM (mặc định là Gemini) **phải thuộc một Google Cloud project có bật thanh toán**. Bản miễn phí có thể dùng nội dung gửi lên để cải thiện sản phẩm, không chấp nhận được với dữ liệu CV.
- **Khi chưa có key trả phí: chỉ test bằng CV giả trong `fixtures/` của repo cv-assist. Tuyệt đối không dùng CV thật** của người dùng, của nhân viên, hay của chính người test.
- Đặt ngân sách và cảnh báo chi phí trong Google Cloud Billing cho project chứa key.
- apps/api không lưu và không log nội dung CV, email hay SĐT. Log chỉ chứa thông tin meta (tính năng, model, số token, thời gian xử lý). Phía vnejob cũng không nên log body của các request gửi sang cv-assist.
- Trước khi upload CV để bóc tách (Phase 3) phải có dòng xin đồng ý xử lý dữ liệu. Nội dung dòng này do bộ phận pháp lý của vnejob duyệt.

## 2. Mô hình tích hợp

```
Trình duyệt (vnejob) → backend vnejob → apps/api (cv-assist) → nhà cung cấp LLM
```

- Chỉ backend được gọi cv-assist. Khóa dịch vụ không bao giờ xuất hiện ở frontend.
- Bản demo `apps/web` làm đúng vai trò này qua route handler phía server của Next.js. Backend vnejob thay cho phần đó.

## 3. Xác thực

| Header | Bắt buộc với | Ý nghĩa |
|---|---|---|
| `x-api-key` | mọi request, kể cả `/health` | Khóa dịch vụ (`CV_AI_SERVICE_API_KEY` của cv-assist). Sai hoặc thiếu thì trả `401`. |
| `x-user-id` | mọi route `/api/*` | Id người dùng phía vnejob, dùng để tính hạn mức. Tối đa 128 ký tự, chỉ gồm `A–Z a–z 0–9 _ . : -`. Không gửi email hay SĐT vào đây. |

Ai có khóa dịch vụ thì có thể gửi bất kỳ `x-user-id` nào, nên khóa phải được giữ như mật khẩu và nên xoay vòng định kỳ.

## 4. Định dạng lỗi

Mọi lỗi trả về theo cùng một dạng. `message` viết bằng tiếng Việt và hiển thị thẳng cho người dùng được:

```json
{ "error": { "code": "UNAUTHORIZED", "message": "Yêu cầu không được xác thực." } }
```

Danh sách `code` và HTTP status nằm trong `packages/cv-schema/src/api/common.ts` (`ERROR_CODES`, `ERROR_HTTP_STATUS`, `ERROR_MESSAGES_VI`).

## 5. Endpoint hiện có (Phase 0)

| Endpoint | Mô tả |
|---|---|
| `GET /health` | `{ status: "ok" \| "degraded", db: "ok" \| "error" }`. Trả `503` khi database lỗi. |
| `GET /api/cv-ai/status` | `{ aiEnabled }`: dựa vào đây để quyết định có hiện các nút AI hay không. |

Các endpoint AI (`/draft`, `/skills`, `/summary`, `/rewrite-bullets`, `/improve-text`, `/review`, `/parse`, `/feedback`) sẽ được bổ sung lần lượt từ Phase 1 đến Phase 4.

## 6. Ghi chú cho vnejob: lỗi d và e trên site hiện tại

Bản demo đã làm đúng hai điểm dưới đây; vnejob nên sửa phía mình theo cùng cách.

- **Lỗi d: tab "chứng chỉ" viết thường.**
  - Tên các tab của trình soạn nên lấy từ **một mảng hằng duy nhất**, viết hoa chữ cái đầu đồng nhất.
  - cv-assist có sẵn mảng `EDITOR_TABS` trong `@cv-assist/cv-schema`: Cá nhân, Kinh nghiệm, Học vấn, Kỹ năng, **Chứng chỉ**, Giải thưởng, Dự án, Hoạt động, Sở thích, Xem trước.
  - Test `labels-format.test.ts` kiểm tra cách viết hoa của các tên này.
- **Lỗi e: CV tiếng Anh nhưng tiêu đề mục vẫn là tiếng Việt.**
  - Tiêu đề mục trong bản xem trước **và** PDF phải lấy theo ngôn ngữ của CV, không theo ngôn ngữ giao diện. Dùng `SECTION_LABELS[cv.language]`, ví dụ `MỤC TIÊU NGHỀ NGHIỆP` ↔ `CAREER OBJECTIVE`.
  - Các nhãn phụ dùng `CV_LABELS[cv.language]` ("Hiện tại" ↔ "Present", "Điện thoại" ↔ "Phone"…).
  - Ngày tháng định dạng bằng `formatDateRange` (`03/2021` ↔ `Mar 2021`), số điện thoại bằng `formatPhone` (`0912 345 678` ↔ `+84 912 345 678`).
  - Ngôn ngữ của CV cần được lưu thành một trường riêng (`cv.language`). Từ Phase 3, `/parse` tự nhận diện và trả về `detectedLanguage`; từ Phase 4, người dùng đổi được thiết lập này trong trình soạn.
- **Liên quan tới lỗi b (ký tự "▯"):** bản xem trước và PDF nên vẽ icon bằng SVG thay vì icon font. Icon font nằm trong vùng ký tự Private Use; khi người dùng tải lại chính file PDF đó lên để bóc tách, các ký tự này biến thành "▯".

## 7. Sẽ bổ sung

- Bảng "bước trong luồng của vnejob ↔ API cần gọi" (Phase 2–4).
- Bảng map dữ liệu giữa `CvSchema` và model CV của vnejob; cột phía vnejob để team vnejob điền (xem trước bản thiết kế schema ở PLAN.md §3).
- Hướng dẫn chép các component AI trong `apps/web/src/components/cv-ai/` (Phase 2).
- Hạn mức theo ngày, header `x-cv-ai-quota-remaining`, `/feedback` (Phase 1–2).
