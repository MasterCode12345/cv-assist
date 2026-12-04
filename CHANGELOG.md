# Changelog

Lịch sử thay đổi của cv-assist theo từng phase. Chi tiết, số liệu đo và lý do từng quyết định ở [docs/cv-assist/PLAN.md](docs/cv-assist/PLAN.md); lịch sử prompt ở [apps/api/src/prompts/CHANGELOG.md](apps/api/src/prompts/CHANGELOG.md).

## v0.1.0 (2026-12-04)

Bản bàn giao đầu tiên cho vnejob: đủ các tính năng AI của `/tao-cv`, chạy được với model thật (Gemini) hoặc model giả, kèm tài liệu tích hợp và đưa vào chạy thật.

### Phase 7: rà soát toàn bộ và đóng gói bàn giao

- Rà soát bảo mật, quyền riêng tư, xử lý lỗi, code thừa, `npm audit`, biến môi trường, khả năng truy cập, có thêm một lượt rà soát độc lập. Kết quả xếp theo mức độ ở [docs/cv-assist/REVIEW.md](docs/cv-assist/REVIEW.md), gồm 9 điểm đã sửa (kèm test) và 7 việc cần quyết.
- `/match`: mục tiêu nghề nghiệp do AI viết dùng đúng số năm kinh nghiệm của CV, cùng số với hộp thoại so khớp (`cvYearsOfExperience`: số ghi trong mục tiêu → định hướng → cộng từ ngày làm việc). Không còn `[X] năm`, không viết "11 năm" từ nhóm "Trên 10 năm", không đổi "N năm kinh nghiệm quản lý" thành tổng số năm. Câu không nối "và… và…" (prompt `2026-12-04.4` + lớp kiểm `summary-guard`).
- Bảo mật và quyền riêng tư:
  - chặn DOCX "zip bomb" trước khi giải nén (giới hạn 50 MB sau giải nén);
  - stack lỗi in ra khi phát triển không còn kèm message (lỗi query có thể chứa nội dung CV);
  - lỗi giữa lúc stream không còn bị Express in nguyên object;
  - file tải lên không kèm đồng ý được xóa trắng ngay.
- Khả năng truy cập: gợi ý dưới ô gắn với ô nhập, nhóm chọn mẫu CV có tên, cột biểu đồ thống kê có vòng focus.
- Tài liệu bàn giao:
  - [ARCHITECTURE.md](docs/cv-assist/ARCHITECTURE.md): sơ đồ và luồng từng tính năng;
  - [DEMO.md](docs/cv-assist/DEMO.md): kịch bản 10 phút;
  - README: có "Chạy thử trong 5 phút", bảng biến môi trường khớp code (thêm `NODE_ENV`, `POSTGRES_*`);
  - 13 ảnh chụp màn hình ở `docs/cv-assist/screenshots/` (`npm run docs:screenshots`, danh sách ở `e2e/doc-shots.mjs`);
  - INTEGRATION.md và GO-LIVE.md rà lại theo toàn bộ tính năng.

### Phase 6: so CV với tin tuyển dụng và dịch toàn bộ CV

- `POST /api/cv-ai/match`: dán tin tuyển dụng (80–8000 ký tự, không tải từ link). AI trích yêu cầu (cache theo mã băm của tin, tin là dữ liệu, bỏ qua mọi câu lệnh trong tin). **Tỉ lệ khớp do code tính** (`matchCv`) theo 5 nhóm có trọng số, kèm từ khóa đã có / còn thiếu. Yêu cầu về tuổi, giới tính, ngoại hình, hôn nhân **không bao giờ được dùng để so khớp**. 2–3 gợi ý (thứ tự kỹ năng, chức danh, mục tiêu) có Dùng / Bỏ / Hoàn tác; không bao giờ tự thêm kỹ năng.
- `POST /api/cv-ai/translate-cv`: dịch các ô nội dung của CV trong một lượt (không gửi họ tên, liên hệ, tên công ty, trường). Code kiểm từng ô: giữ số, chỗ trống `[ ]`, tên riêng; ô không đạt giữ bản gốc kèm lý do. Xem lại theo mục trước khi áp dụng; toast đổi ngôn ngữ và thẻ "Nội dung đúng ngôn ngữ CV" có nút "Dịch toàn bộ CV bằng AI".
- Fixture tin tuyển dụng giả (có yêu cầu không công bằng và câu chèn lệnh), unit test, e2e, smoke.

### Phase 5: đo lường, quyền riêng tư, tài liệu bàn giao

- `GET /admin/cv-ai/stats` với khóa quản trị riêng (`x-admin-key`) và trang `/admin/ai` (mật khẩu, cookie httpOnly ký HMAC): request theo ngày và tính năng, người dùng, tỉ lệ lỗi, chuyển model, hết lượt, p50/p95, token, chi phí ước tính, cache, tỉ lệ bấm "Dùng". Dữ liệu thử nghiệm (model giả, smoke, eval, e2e) mặc định bị loại (`is_test`).
- Giữ dữ liệu: `CV_AI_LOG_RETENTION_DAYS` (90), `CV_DRAFT_RETENTION_DAYS` (30), `npm run db:prune [-- --dry-run]`.
- README, INTEGRATION.md bản hoàn chỉnh, GO-LIVE.md (checklist đưa vào chạy thật).

### Phase 4: kiểm tra CV và ngôn ngữ CV

- `reviewCv` trong cv-schema: **điểm do code tính** từ 16 mục có trọng số (không xét tuổi, giới tính, ảnh), chạy ngay trên trình duyệt, không tốn lượt. `POST /api/cv-ai/review`: 3–5 góp ý của AI gắn với từng ô, kèm câu ví dụ đã qua lớp chặn số và bằng cấp.
- Panel "Kiểm tra CV", nhảy tới đúng ô; công tắc ngôn ngữ CV vi/en (tiêu đề mục, tên ngoại ngữ theo ngôn ngữ CV).

### Phase 3: up CV có sẵn

- `POST /api/cv-ai/parse`: PDF, DOCX, TXT, PNG, JPG ≤ 5 MB, kiểm loại file thật bằng magic bytes, xử lý trong bộ nhớ, cần người dùng đồng ý. Đối chiếu với lớp chữ của file, đánh dấu ô "chưa chắc"; sửa lỗi a (địa chỉ nhận nhầm), b (ký tự icon), c (câu bị ngắt dòng).
- Màn xem lại Ghi đè / Gộp / Bỏ qua từng mục; placeholder `[…]` được tô và nhắc khi xuất PDF. 8 CV giả trong `fixtures/cv-samples/`, `npm run eval:cv-ai`.

### Phase 2 và 2.1: AI hỗ trợ tạo CV

- `/draft` (chức danh, mục tiêu, kỹ năng, chứng chỉ), `/summary` (stream NDJSON), `/rewrite-bullets`. Lớp chặn số (số không có trong input thành `[X%]`/`[X]`), chặn bằng cấp và loại nơi làm việc tự thêm, giữ từ ước lượng.
- BFF của bản demo giữ khóa dịch vụ ở phía server; model giả cho phát triển giao diện; E2E trình duyệt (`npm run e2e`).

### Phase 1: nền tảng backend

- Gateway AI SDK v7: thử lại khi 429/503, chuyển một lần từ model main sang fast, thời gian chờ theo đo thực tế. Bảng `cv_ai_requests`, `cv_ai_cache`, `cv_ai_feedback`, `cv_ai_usage_daily`, `cv_drafts`; hạn mức theo ngày (giờ Việt Nam); log chỉ có meta.
- `/skills` (có cache), `/improve-text`, `/feedback`; `PROMPT_VERSION` + khóa prompt; OpenAPI sinh từ Zod; `smoke:cv-ai`.

### Phase 0: khung dự án

- Monorepo npm workspaces: `packages/cv-schema` (Zod, dựa trên JSON Resume), `apps/api` (Express 5, xác thực `x-api-key` / `x-user-id`), `apps/web` (Next.js 16, trình soạn CV 10 tab, 4 mẫu, in PDF); Postgres qua docker compose.
