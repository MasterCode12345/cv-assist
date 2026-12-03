# cv-assist: hướng dẫn tích hợp cho vnejob

> **Trạng thái:** cập nhật sau Phase 1 (backend nền tảng). Tài liệu được bổ sung sau mỗi phase và hoàn chỉnh ở Phase 5.
> Thiết kế chi tiết nằm trong [PLAN.md](PLAN.md).
> Tài liệu OpenAPI 3.1 nằm ở [openapi.json](openapi.json), sinh từ schema Zod; service đang chạy cũng phục vụ tại `GET /api/cv-ai/openapi.json`.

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

Các lỗi phía vnejob nên xử lý riêng:

| `code` | HTTP | Nên làm gì ở giao diện |
|---|---|---|
| `RATE_LIMITED` | 429 | Hiện `message` (có số lượt, ví dụ "Bạn đã dùng hết 30 lượt AI hôm nay…") và khóa các nút AI tới `details.resetAt` (00:00 giờ Việt Nam). |
| `AI_BUSY` | 503 | Provider quá tải hoặc chạm giới hạn số lượt mỗi phút; cv-assist đã tự thử lại 2 lần. Hiện `message` và cho bấm thử lại sau `Retry-After` giây (nếu có). Không trừ lượt. |
| `AI_DISABLED` | 503 | Ẩn các nút AI. Nên gọi `/api/cv-ai/status` khi mở trình soạn để biết trước. |
| `AI_TIMEOUT`, `AI_PROVIDER_ERROR`, `AI_OUTPUT_INVALID` | 504 / 502 | Hiện `message`, cho thử lại. Không trừ lượt. |

## 5. Endpoint hiện có (sau Phase 1)

| Endpoint | Dùng ở bước nào | Mô tả |
|---|---|---|
| `GET /health` | Giám sát | `{ status, db }`; trả `503` khi database lỗi. Cần `x-api-key`. |
| `GET /api/cv-ai/status` | Khi mở trình soạn | `{ aiEnabled }`: có hiện các nút AI hay không. |
| `POST /api/cv-ai/skills` | Tab Kỹ năng (chip gợi ý, từ Phase 2) | Vào: `{industry, specialization, yearsOfExperience, language, existingSkills[]}`. Ra: `{requestId, professional[], tools[], soft[], cached}`. Kỹ năng đã có bị loại khỏi kết quả. Trúng cache thì không trừ lượt. |
| `POST /api/cv-ai/improve-text` | Menu "Cải thiện" của các ô văn bản dài (UI ở Phase 2) | Vào: `{text (≤ 3000 ký tự), action: fix \| professional \| shorten \| translate, language}`. Với `translate`, `language` là **ngôn ngữ đích**; với `fix`, văn bản giữ nguyên ngôn ngữ gốc. Ra: `{requestId, text}`. |
| `POST /api/cv-ai/feedback` | Khi người dùng bấm Dùng / Bỏ | Vào: `{requestId, accepted, item?}`. Trả `204`. `requestId` phải thuộc đúng `x-user-id`, nếu không thì trả `404`. |
| `GET /api/cv-ai/openapi.json` | Tích hợp | Tài liệu OpenAPI. |
| `/api/cv-drafts` (GET, POST) và `/api/cv-drafts/{id}` (GET, PUT, DELETE) | **Chỉ cho bản demo** | Lưu bản nháp; vnejob dùng hệ lưu trữ của mình. |

Các endpoint `/draft`, `/summary`, `/rewrite-bullets` (Phase 2), `/parse` (Phase 3) và `/review` (Phase 4) sẽ được bổ sung sau.

**Lưu ý chung cho phía UI:**

- **AI không bao giờ tự ghi đè nội dung.** Kết quả trả về chỉ là đề xuất; giao diện hiện đề xuất kèm nút Dùng / Bỏ, rồi gửi `/feedback`.
- **Header của mọi response AI:**
  - `x-cv-ai-request-id`: dùng cho `/feedback`;
  - `x-cv-ai-quota-limit` và `x-cv-ai-quota-remaining`: dùng để hiện "Còn N lượt hôm nay";
  - `x-cv-ai-model`: model thực sự đã tạo ra kết quả; `x-cv-ai-model-fallback-from` chỉ có khi đã tự chuyển model.
- **Tự chuyển model:** tác vụ dùng model main (hiện là `professional`, `translate`; Phase 2 thêm draft, summary, rewrite-bullets) mà model main vẫn quá tải hoặc hết giờ sau các lần thử lại thì cv-assist tự gọi lại MỘT lần bằng model fast.
  - Body có `model` và `fallbackFrom` (null nếu không chuyển).
  - Vẫn chỉ trừ một lượt.
  - Phía vnejob không cần xử lý gì thêm; có thể dùng hai trường này để thống kê.

### Hạn mức

- Mỗi `x-user-id` có `CV_AI_DAILY_LIMIT_PER_USER` lượt mỗi ngày (mặc định 30), dùng chung cho mọi tính năng AI. Ngày tính theo giờ Việt Nam.
- **Không tính lượt:** trúng cache, lỗi do provider (`AI_BUSY`, `AI_PROVIDER_ERROR`, `AI_OUTPUT_INVALID`, `AI_TIMEOUT`), và dữ liệu không hợp lệ.
- Bộ đếm tăng bằng một câu lệnh nguyên tử trong Postgres, nên nhiều request cùng lúc không vượt hạn mức (đã có test tích hợp).

### Những gì được lưu và gửi cho LLM

- `cv_ai_requests` chỉ có thông tin meta: tính năng, provider, model, phiên bản prompt, số token, thời gian xử lý, trạng thái, mã lỗi. Không có nội dung.
- `cv_ai_cache` chỉ lưu tham số không định danh (ngành, chuyên môn, nhóm năm, ngôn ngữ) và danh sách kỹ năng gợi ý.
- `/skills` chỉ gửi ngành, chuyên môn và nhóm số năm. `/improve-text` gửi đúng đoạn văn người dùng chọn cải thiện.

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
- Component menu "Cải thiện" và chip gợi ý kỹ năng (Phase 2).
