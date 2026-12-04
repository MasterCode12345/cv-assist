# Kiến trúc cv-assist (tóm tắt 1 trang)

Chi tiết từng endpoint ở [INTEGRATION.md](INTEGRATION.md), quyết định thiết kế ở [PLAN.md](PLAN.md).

## Sơ đồ

```mermaid
flowchart LR
  U["Trình duyệt<br/>trình soạn CV"] -- "/api/cv-ai/*<br/>(không có khóa)" --> BFF["Next.js BFF<br/>apps/web · /api/[...path]"]
  ADM["Trang /admin/ai<br/>(mật khẩu, cookie httpOnly)"] -- "x-admin-key<br/>(phía server)" --> API
  BFF -- "x-api-key, x-user-id" --> API["apps/api<br/>Express 5 + AI SDK"]
  API -- "prompt + &lt;user_data&gt;<br/>schema đầu ra" --> LLM["Gemini<br/>model main / fast"]
  API -- "log meta, lượt, cache,<br/>feedback, bản nháp" --> DB[("PostgreSQL")]
  S["packages/cv-schema<br/>Zod + hàm thuần"] -. "dùng chung" .- BFF
  S -. "dùng chung" .- API
```

- **Chỉ `apps/api` gọi LLM.** Trình duyệt chỉ gọi BFF cùng origin. BFF gắn `x-api-key` và `x-user-id` ở phía server. Khóa không bao giờ xuống trình duyệt.
- **`packages/cv-schema`** là nguồn sự thật duy nhất cho `Cv`, input/output của mọi endpoint và các hàm thuần chạy được cả ở trình duyệt lẫn api: chấm điểm (`reviewCv`), so khớp (`matchCv`), áp kết quả (`applyParsedCv`, `applyTranslation`, `applyMatchSuggestion`), placeholder.
- **vnejob tích hợp** bằng cách thay BFF của bản demo bằng backend của vnejob (cùng hai header), và chép các component trong `apps/web/src/components/cv-ai/` nếu muốn dùng lại giao diện.

## Một request AI đi qua những gì

1. `requestId` → log HTTP chỉ có meta → `/admin/*` dùng khóa quản trị riêng → mọi đường khác cần `x-api-key` (so khớp thời gian hằng) → `/api/*` cần `x-user-id`.
2. `beginAiRequest`: mỗi request AI có đúng một dòng `cv_ai_requests` dù kết cục ra sao. `requireAi`: `CV_AI_ENABLED=false` thì trả `503 AI_DISABLED`. Body JSON có giới hạn kích thước, validate bằng Zod.
3. **Giữ lượt** (30 lượt/người/ngày, giờ Việt Nam, đếm nguyên tử trong Postgres). Lỗi hoặc không có kết quả dùng được thì **hoàn lượt**.
4. **Prompt**: chỉ dẫn cố định và dữ liệu người dùng nằm trong khối `<user_data>`, được nhắc là dữ liệu, không phải lệnh. CV gửi đi đã bỏ họ tên, liên hệ, ảnh khi tính năng không cần tới.
5. **Gateway**: gọi model `main`, thử lại khi gặp 429/503, hết giờ hoặc quá tải thì chuyển một lần sang model `fast`. Đầu ra phải khớp schema, sai thì `AI_OUTPUT_INVALID`.
6. **Lớp kiểm bằng code** (AI không bao giờ là bước cuối): số không có trong input thành `[X]`/`[X%]`; bằng cấp hoặc loại nơi làm việc tự thêm bị bỏ; từ khóa không có căn cứ bị bỏ; bản dịch đổi số, tên riêng hay placeholder thì giữ bản gốc.
7. Trả kết quả kèm model đã dùng. **Không ghi gì vào CV**: người dùng bấm Dùng / Bỏ / Hoàn tác trên giao diện, rồi gửi `/feedback`.

## Luồng từng tính năng

| Tính năng                     | AI làm                                                                   | Code làm                                                                                                                         | Cache / lượt                                       |
| ----------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `/skills`                     | gợi ý kỹ năng theo ngành, chuyên môn, số năm                             | bỏ tên trùng gần giống, tên ngành, kỹ năng người dùng đã có                                                                      | cache theo tham số + prompt + model; 1 lượt        |
| `/improve-text`               | sửa lỗi, viết chuyên nghiệp, rút gọn, dịch một đoạn                      | chặn số bịa, giữ placeholder                                                                                                     | 1 lượt                                             |
| `/draft`                      | chức danh, 3 mục tiêu, kỹ năng, chứng chỉ                                | chặn bằng cấp, nơi làm việc, số bịa; chứng chỉ ngoại ngữ vào mục Ngoại ngữ                                                       | 1 lượt                                             |
| `/summary` (stream NDJSON)    | viết mục tiêu nghề nghiệp, hiện chữ dần                                  | chuyển model chỉ trước đoạn đầu tiên; chặn bằng cấp tự thêm                                                                      | 1 lượt                                             |
| `/rewrite-bullets`            | mô tả công việc → gạch đầu dòng                                          | số bịa thành `[X%]`, giữ từ ước lượng, thêm placeholder khi kết quả chung chung                                                  | 1 lượt                                             |
| `/parse`                      | đọc CV (chữ hoặc ảnh) → `Cv`                                             | magic bytes, ≤ 5 MB, xử lý trong bộ nhớ; đối chiếu lớp chữ; sửa lỗi a, b, c; đánh dấu ô "chưa chắc"; màn xem lại Ghi đè/Gộp/Bỏ qua | 1 lượt                                             |
| `/review`                     | 3–5 góp ý gắn với từng ô, kèm câu ví dụ                                  | **điểm do `reviewCv` tính** (16 mục, không xét tuổi, giới tính, ảnh); chặn số và bằng cấp                                         | điểm: 0 lượt; góp ý: 1 lượt                         |
| `/match`                      | trích yêu cầu từ tin tuyển dụng; viết mục tiêu theo vị trí               | **tỉ lệ khớp do `matchCv` tính**; yêu cầu tuổi/giới tính/ngoại hình/hôn nhân bị loại; không thêm kỹ năng; số năm đúng theo CV     | yêu cầu cache theo mã băm của tin; 1 lượt          |
| `/translate-cv`               | dịch danh sách ô đã chọn                                                 | chọn ô (không gửi họ tên, liên hệ, tên công ty); kiểm từng ô (số, `[ ]`, tên riêng, độ dài); xem lại theo mục                      | 1 lượt; không dịch được ô nào thì hoàn lượt         |
| `/feedback`                   | không                                                                    | ghi Dùng / Bỏ theo `requestId`                                                                                                   | không tính lượt                                    |
| `GET /admin/cv-ai/stats`      | không                                                                    | thống kê từ `cv_ai_requests` (mặc định loại dữ liệu thử nghiệm), chi phí ước tính                                                | khóa `x-admin-key` riêng                           |

## Dữ liệu lưu trong Postgres

| Bảng                 | Nội dung                                                                | Giữ                               |
| -------------------- | ----------------------------------------------------------------------- | --------------------------------- |
| `cv_ai_requests`     | meta mỗi request: tính năng, model, thời gian, token, mã lỗi, `is_test` | `CV_AI_LOG_RETENTION_DAYS` (90)   |
| `cv_ai_usage_daily`  | số lượt đã dùng theo người dùng và ngày                                 | như log                           |
| `cv_ai_cache`        | kết quả `/skills` và yêu cầu trích từ tin tuyển dụng (khóa là mã băm)   | `CV_AI_CACHE_TTL_DAYS`            |
| `cv_ai_feedback`     | Dùng / Bỏ theo request và mục                                           | như log                           |
| `cv_drafts`          | bản nháp CV của bản demo (vnejob dùng kho riêng)                        | `CV_DRAFT_RETENTION_DAYS` (30)    |

File CV tải lên **không** được lưu. Nội dung CV, email, SĐT **không** có trong log. `npm run db:prune` xóa dữ liệu quá hạn.
