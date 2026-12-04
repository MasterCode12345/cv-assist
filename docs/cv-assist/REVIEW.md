# Báo cáo rà soát độc lập (`cv-assist` v0.1.0)

> Rà soát mã nguồn và cấu hình trước khi đóng gói `v0.1.0` (Phase 7).
> Đã xác nhận ngày 2026-12-04: `npm run check` (lint, Prettier, typecheck, 295 unit test `@cv-assist/cv-schema`, 303 unit test `@cv-assist/api`, 19 integration test, build) và `npm audit --omit=dev` (0 lỗ hổng) đều đạt.

## 1. Bảo mật & Xác thực

- **Tách khóa dịch vụ và khóa quản trị:**
  - `apps/api/src/middleware/auth.ts` dùng `requireKey` so sánh `sha256` bằng `timingSafeEqual` cho cả `x-api-key` (`CV_AI_SERVICE_API_KEY`) và `x-admin-key` (`CV_ADMIN_KEY`).
  - `apps/api/src/config/env.ts` bắt buộc `CV_ADMIN_KEY !== CV_AI_SERVICE_API_KEY`, tối thiểu 24 ký tự; nếu không đặt `CV_ADMIN_KEY`, toàn bộ `/admin/*` trả `404` (`apps/api/src/features/admin.ts`).
- **BFF phía web không lộ khóa ra trình duyệt:**
  - `apps/web/src/app/api/[...path]/route.ts` chỉ cho phép `ALLOWED_ROOTS = Set(['cv-ai', 'cv-drafts'])`, chặn path traversal (`..`, `.`), giới hạn `MAX_BODY_BYTES = 6 * 1024 * 1024`, gắn `x-api-key` và cookie ẩn danh `cv_demo_uid` (`httpOnly`, `sameSite: 'lax'`) ở phía server.
  - Trang `/admin/ai` (`apps/web/src/lib/server/admin.ts`, `apps/web/src/app/admin/ai/dang-nhap/route.ts`) kiểm tra mật khẩu bằng `timingSafeEqual`, trì hoãn 800ms khi sai, ký cookie phiên `cv_admin_session` bằng HMAC-SHA256 (`httpOnly`, `sameSite: 'strict'`, `path: '/admin'`), gọi `GET /admin/cv-ai/stats` từ phía server.
- **Upload file (`/api/cv-ai/parse`):**
  - `apps/api/src/features/parse/handler.ts` dùng `multer.memoryStorage()` với giới hạn 5 MB (`PARSE_LIMITS.maxFileBytes`), 1 file, yêu cầu `consent=true`, kiểm tra loại file thật qua `requireSupportedFile`, và xóa trắng buffer trong khối `finally` (`buffer.fill(0)`, `modelBytes?.fill(0)`).
- **Chặn `mock` trên production:**
  - `apps/api/src/config/env.ts` từ chối khởi động nếu `CV_AI_PROVIDER === 'mock'` khi `NODE_ENV === 'production'`.
- **Quản lý bí mật & Git:**
  - `.gitignore` đã loại `.env`, `.env.*` (trừ `.env.example`), `e2e/output/`, `eval-results/`, `dist/`, `.next/`.

## 2. Quyền riêng tư & Bảo vệ dữ liệu

- **Logger theo danh sách cho phép (allowlist):**
  - `apps/api/src/lib/logger.ts` chỉ ghi các trường trong `LOG_FIELDS`, cắt chuỗi tối đa 200 ký tự; không ghi body request, nội dung CV, email, SĐT, `x-user-id` hay object lỗi thô của AI SDK.
- **Ẩn PII trước khi gửi cho LLM:**
  - `apps/api/src/features/match.ts` và `apps/api/src/features/translate-cv.ts` đều xóa `basics.image` (`''`); `/translate-cv` dùng `collectTranslatableFields` và `collectProtectedTerms` để không gửi họ tên, liên hệ, tên công ty/trường.
  - `/match` không dùng yêu cầu tuổi, giới tính, ngoại hình, hôn nhân để chấm điểm (`separateUnfairRequirements`).
- **Dọn dữ liệu theo hạn giữ:**
  - `apps/api/src/services/prune.ts` chạy toàn bộ trong một transaction (`db.transaction`), xóa theo thứ tự khóa ngoại (`cv_ai_feedback` → `cv_ai_requests`, `cv_ai_usage_daily`, `cv_drafts`, `cv_ai_cache`), hỗ trợ `--dry-run`.

## 3. Xử lý lỗi, Độ tin cậy & Lớp kiểm AI

- **Error handler (`apps/api/src/middleware/error-handler.ts`):**
  - Chuẩn hóa lỗi Zod, body-parser và lỗi không lường trước về `ErrorResponse`; chỉ in `error.stack` khi `NODE_ENV === 'development'`.
- **AI Gateway (`apps/api/src/ai/gateway.ts`):**
  - Có retry theo chính sách, timeout riêng cho `generateStructured` và `streamText` (tách `firstChunkTimeoutMs` và `totalTimeoutMs`), chuyển một lần từ `main` sang `fast` khi đủ điều kiện, và tắt log lỗi mặc định của AI SDK (`onError: () => undefined`) để tránh lộ prompt.
- **Lớp kiểm đầu ra AI:**
  - `/match` (`apps/api/src/features/match.ts` + `apps/api/src/services/summary-guard.ts`): ép đúng số năm kinh nghiệm của CV (`fixYearsOfExperience`), gộp chuỗi `"và… và…"` (`joinChainedConjunctions`), chặn số bịa (`guardNumbers`), chặn bằng cấp/nơi làm việc tự thêm, và loại bỏ gợi ý nhắc kỹ năng CV chưa có.
  - `/translate-cv` (`apps/api/src/features/translate-cv.ts`): giữ nguyên bản gốc kèm lý do nếu làm đổi số, chỗ trống `[ ]` hoặc tên riêng được bảo vệ.

## 4. Điểm cần kiểm tra & việc còn lại trước khi gắn tag `v0.1.0`

1. **Chạy cổng kiểm tra đầy đủ trong terminal có Node.js ≥ 22.13:**
   - `npm run check` (lint, format:check, typecheck, unit test, integration test, build)
   - `npm audit --omit=dev` (kiểm tra lỗ hổng thư viện runtime)
2. **Các mục go-live ngoài mã nguồn (đã ghi trong [GO-LIVE.md](GO-LIVE.md)):**
   - Chuyển sang key Gemini trả phí + đặt budget alert trên Google Cloud Billing; đặt `CV_AI_FREE_TIER=false`.
   - Thu hồi toàn bộ key thử đã dùng khi phát triển.
   - Chạy `npm run eval:cv-ai -- --dir=/duong/dan/ngoai/repo` trên bộ CV thật đã ẩn danh và có đồng ý bằng văn bản.
   - Nhờ bộ phận pháp lý duyệt `CONSENT_TEXT` và chính sách quyền riêng tư.
