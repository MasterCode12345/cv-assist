# cv-assist

Module AI cho trình tạo CV (`/tao-cv`), viết thành **service REST độc lập** để vnejob tích hợp sau.
Repo gồm:

- `apps/api`: service Express, mọi endpoint nằm dưới `/api/cv-ai`.
- `apps/web`: bản demo Next.js mô phỏng trình soạn CV. Các component AI được viết tách riêng để chép sang dự án khác.
- `packages/cv-schema`: schema Zod dùng chung cho CV và cho input/output của mọi endpoint.

Tài liệu: [SPEC](docs/cv-assist/SPEC.md) · [PLAN](docs/cv-assist/PLAN.md) · [INTEGRATION](docs/cv-assist/INTEGRATION.md)

> ## ⚠️ Quy định dữ liệu CV
>
> - API key Gemini **phải thuộc một Google Cloud project có bật thanh toán**. Bản miễn phí có thể dùng nội dung gửi lên để cải thiện sản phẩm.
> - **Khi chưa có key trả phí: chỉ test bằng CV giả trong `fixtures/`. Tuyệt đối không dùng CV thật**, kể cả CV của chính mình.
> - Đặt ngân sách (budget) và cảnh báo chi phí trong Google Cloud Billing cho project chứa key trước khi bật `CV_AI_ENABLED`.
> - Không log, không commit nội dung CV, email hay số điện thoại thật.

## Yêu cầu

- Node.js ≥ 22.13 (`nvm use` đọc file `.nvmrc`), npm 10
- Docker Desktop (chạy PostgreSQL 18 + pgvector)

## Chạy trên máy

```bash
npm install
cp .env.example .env
# Đặt khóa dịch vụ (tối thiểu 24 ký tự):
#   CV_AI_SERVICE_API_KEY=<kết quả của: openssl rand -hex 32>
npm run db:up      # bật Postgres (docker compose), đợi tới khi healthy
npm run db:migrate # tạo/cập nhật bảng (chạy lại mỗi khi có migration mới)
npm run dev        # build schema, rồi chạy song song: schema (watch), api, web
```

**API key của LLM:**

- Khi `CV_AI_ENABLED=true`, api **không khởi động** nếu thiếu key của provider đang chọn (mặc định `GOOGLE_GENERATIVE_AI_API_KEY`).
- Chưa có key thì đặt `CV_AI_ENABLED=false`: api vẫn chạy, các endpoint AI trả 503 `AI_DISABLED`.
- Key và các giá trị bí mật không bao giờ được in ra log hay thông báo lỗi.

### Smoke test với model thật

```bash
npm run cv-ai:check    # gọi thử 1 request rất nhỏ cho mỗi model (fast, main): key và tên model dùng được không
npm run cv-ai:probe -- --models=gemini-3.8-flash,gemini-3.5-flash-lite   # đo nhiều model, mỗi model 1 lần
npm run smoke:cv-ai    # đủ 9 bước: skills, fix, professional, shorten, translate, draft, summary, rewrite, review
npm run smoke:cv-ai -- --only=draft,summary,rewrite   # chỉ chạy vài bước để tiết kiệm lượt
```

- **Cần:** đã điền key vào `.env`, đã chạy `npm run db:up` và `npm run db:migrate`.
- **Smoke test chỉ dùng dữ liệu giả** viết sẵn trong `apps/api/src/scripts/smoke-cv-ai.ts`. Nó in văn bản trước/sau để đánh giá chất lượng tiếng Việt, kèm model, số token và thời gian xử lý đọc từ `cv_ai_requests`.
- **Chi phí:** chạy đủ 9 bước tốn khoảng 9 lượt gọi model (bước skills gọi 2 lần nhưng lần 2 lấy từ cache) và dùng một `x-user-id` mới. Key miễn phí chỉ có khoảng 20 lượt/ngày cho mỗi model, nên dùng `--only=`.
- **Bước rewrite** kiểm tra luôn: mọi con số trong gạch đầu dòng phải có trong mô tả gốc.
- **Bước review** (`--only=review`) gửi một CV giả nhiều điểm yếu và kiểm: 3–5 góp ý, mỗi góp ý trỏ đúng một ô có trong CV (không phải ô thông tin cá nhân), không có số ngoài CV, lời góp ý tiếng Việt, câu ví dụ đúng ngôn ngữ CV, không chấm điểm, không nhận xét thông tin cá nhân.
- **Key bản miễn phí:** giới hạn số lượt mỗi phút rất thấp, nên có thể gặp `AI_BUSY` (503). Đợi một phút rồi chạy lại.

### Đo độ chính xác bóc tách CV (eval)

```bash
npm run eval:cv-ai                                    # 8 CV giả trong fixtures/cv-samples = 8 lượt
npm run eval:cv-ai -- --only=vi-2cot-marketing,en-sales   # chỉ chạy lại vài file
```

- Gửi từng file qua đúng endpoint `/api/cv-ai/parse` (model thật theo `.env`), so với đáp án `<tên>.expected.json`, rồi in độ chính xác theo từng trường, số token và thời gian xử lý.
- **Chỉ dùng CV giả trong `fixtures/cv-samples/`.** Cần key, `npm run db:up` và `npm run db:migrate` như smoke test.
- Cách chấm ghi ở đầu `apps/api/src/scripts/eval-cv-ai.ts`. Cách thêm hoặc sinh lại fixture: [fixtures/cv-samples/README.md](fixtures/cv-samples/README.md).

### Key miễn phí: `CV_AI_FREE_TIER`

`.env.example` đặt sẵn `CV_AI_FREE_TIER=true`. Khi đó `/api/cv-ai/status` trả `freeTier: true` và hộp thoại "Up CV có sẵn" hiện cảnh báo "Bản demo đang dùng key miễn phí — không tải CV thật". Đổi thành `false` khi đã có key trả phí.

### Chạy giao diện với model giả (không tốn lượt)

```bash
CV_AI_PROVIDER=mock CV_AI_MODEL=mock-main CV_AI_MODEL_FAST=mock-fast npm run dev
```

- Mọi nút AI trả nội dung mẫu cố định; `/summary` vẫn stream từng đoạn để thấy chữ hiện dần.
- Model giả cố tình mắc vài lỗi để thấy các lớp chặn bằng code hoạt động: bịa con số 30% (thành `[X%]`), tự thêm "Cử nhân…" vào một phương án mục tiêu (bị bỏ), ghi "Kỹ năng giải quyết vấn đề" (thành "Giải quyết vấn đề"). "Nhận góp ý từ AI" trả 5 góp ý, trong đó một câu ví dụ bịa "25%" (thành `[X%]`), một góp ý trỏ vào email và một trỏ vào kinh nghiệm không có (cả hai bị bỏ, còn 3).
- "Up CV có sẵn" với model giả luôn trả nội dung của `fixtures/cv-samples/vi-2cot-marketing.pdf`, cố ý kèm ba lỗi a, b, c (địa chỉ "Sanitizer and gmail.com", ký tự icon "▯", câu bị ngắt dòng) để thấy phần xử lý bằng code. Tải đúng file đó thì họ tên, email, SĐT khớp; tải file khác thì các trường này bị đánh dấu "chưa chắc".
- Không dùng được khi `NODE_ENV=production`.

### Kiểm tra trên trình duyệt (E2E)

```bash
# Cửa sổ 1: chạy web + api với model giả
CV_AI_PROVIDER=mock CV_AI_MODEL=mock-main CV_AI_MODEL_FAST=mock-fast CV_AI_FREE_TIER=true npm run dev
# Cửa sổ 2:
npm run e2e
```

- `e2e/editor-flow.mjs` mở Chrome headless và điều khiển qua Chrome DevTools Protocol (không cần cài thêm thư viện). Kịch bản đi trọn luồng:
  - CV trống (`/tao-cv/soan/demo`): không có huy hiệu điểm, panel Kiểm tra CV gợi ý 3–5 việc nên làm trước; điền họ tên → hiện điểm, mục chưa có gì để kiểm nằm ở "Chưa kiểm";
  - "Tiếp tục với AI" → chọn gợi ý (kể cả chứng chỉ ngoại ngữ) → Cải thiện / Dùng / Hoàn tác (cả nút trên thanh "Đã dùng gợi ý") → mục tiêu dạng stream → gạch đầu dòng → chip kỹ năng → Ngoại ngữ;
  - placeholder `[…]` được tô trong ô nhập và bản xem trước (không in ra PDF); "Xuất PDF" hỏi lại và nhảy tới đúng ô;
  - "Up CV có sẵn" trong trình soạn bằng fixture thật: báo lỗi `.doc` và file > 5 MB, dòng đồng ý, màn xem lại không ghi vào CV, Hủy, Ghi đè rồi Hoàn tác;
  - lưu nháp → tải lại → cảnh báo rời trang;
  - Kiểm tra CV (1280px): điểm trên thanh công cụ và trong panel, thẻ nhiều chỗ chỉ hiện 2 chỗ kèm "Xem thêm N chỗ", bấm việc cần sửa → tới đúng ô, gõ email → điểm tăng ngay; "Nhận góp ý từ AI" → 3 góp ý, số bịa thành `[X%]`, "Tới ô này" chọn sẵn đúng dòng, nhắc khi CV đã đổi;
  - đổi ngôn ngữ CV sang English → tiêu đề bản xem trước tiếng Anh, ngoại ngữ hiện "English – Intermediate", mục "đúng ngôn ngữ CV" không đạt → Hoàn tác;
  - bản in mẫu 2 cột: khối nền cột bên lặp ở mọi trang;
  - bố cục ở 1000px và 390px (có panel Kiểm tra CV trong tab Xem trước); ở 390px còn tải ảnh chụp CV từ `/tao-cv` để tạo bản nháp mới.
- In ✔/✘ từng bước; ảnh chụp lưu ở `e2e/output/` (không commit). Thoát với mã 1 nếu có bước không đạt, có lỗi console, hoặc có **cảnh báo** console (Chrome chạy với lớp trợ năng để bắt được cảnh báo kiểu "Blocked aria-hidden…").
- Bước kiểm cảnh báo key miễn phí chỉ chạy khi dev server bật `CV_AI_FREE_TIER=true`.
- Cần Chrome hoặc Chromium. Biến tùy chọn: `CHROME_PATH`, `E2E_BASE_URL` (mặc định `http://localhost:$WEB_PORT`), `E2E_OUTPUT`.
- Kịch bản dựa vào nội dung của model giả. Nếu web đang dùng model thật, script dừng ngay sau request AI đầu tiên (tốn tối đa 1 lượt).
- Chưa nằm trong `npm run check` vì cần web đang chạy.

### Mở giao diện

- Web: http://localhost:3001/tao-cv. Luồng chính: "AI hỗ trợ tạo CV" → chọn ngành, chuyên môn, số năm → "Tiếp tục với AI" (tạo bản nháp, mở trình soạn kèm bước gợi ý).
- "Up CV có sẵn" ở `/tao-cv` (tạo bản nháp mới từ file) hoặc trong menu "⋯" của trình soạn (áp vào CV đang soạn). **Chỉ tải CV giả trong `fixtures/cv-samples/`.**
- Bản nháp lưu theo cookie ẩn danh `cv_demo_uid` của trình duyệt; mở lại bằng đường dẫn `/tao-cv/soan/<id>`.
- `/tao-cv/soan/demo?mau=vi` hoặc `?mau=en` mở trình soạn với CV mẫu (dữ liệu giả, chưa lưu).
- Trình duyệt chỉ gọi `/api/cv-ai/*` và `/api/cv-drafts/*` của chính web (BFF). Route handler phía server gắn `x-api-key` và `x-user-id` rồi chuyển sang api; khóa không bao giờ xuống trình duyệt. Web cần `CV_AI_API_URL` và `CV_AI_SERVICE_API_KEY` trong `.env`.
- API: http://localhost:4000. Mọi request phải có header `x-api-key`; các route `/api/*` cần thêm `x-user-id`:

```bash
KEY=$(grep '^CV_AI_SERVICE_API_KEY=' .env | cut -d= -f2)
curl -H "x-api-key: $KEY" http://localhost:4000/health
curl -H "x-api-key: $KEY" -H "x-user-id: demo-user" http://localhost:4000/api/cv-ai/status
```

**Đổi cổng** trong `.env`:

- `WEB_PORT`, `API_PORT`;
- `POSTGRES_PORT`: đổi thì sửa luôn port trong `DATABASE_URL` và `DATABASE_URL_TEST`.

Nếu `npm run db:up` báo `address already in use`, nghĩa là máy đã có PostgreSQL khác chiếm cổng đó; chọn cổng khác, ví dụ 5434.

## Lệnh thường dùng

| Lệnh                                    | Việc làm                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run dev`                           | Chạy schema (watch), api (`tsx watch`) và web (`next dev`) cùng lúc               |
| `npm run db:up` / `db:down`             | Bật / tắt Postgres                                                                |
| `npm run db:generate` / `db:migrate`    | Sinh / chạy migration bằng drizzle-kit                                            |
| `npm run cv-ai:check` · `smoke:cv-ai`   | Gọi model thật (cần key; chỉ dữ liệu giả)                                         |
| `npm run openapi:generate`              | Ghi lại `docs/cv-assist/openapi.json` sau khi đổi schema hoặc endpoint            |
| `npm run prompts:lock`                  | Cập nhật `prompts.lock.json` sau khi đổi prompt và tăng `PROMPT_VERSION`          |
| `npm run lint` · `format` · `typecheck` | Chạy ESLint · Prettier · TypeScript                                               |
| `npm test`                              | Unit test (Vitest), không cần database                                            |
| `npm run test:integration`              | Test tích hợp; cần `npm run db:up` trước                                          |
| `npm run build`                         | Build toàn bộ workspace                                                           |
| `npm run e2e`                           | E2E trình duyệt (cần `npm run dev` với `CV_AI_PROVIDER=mock`)                     |
| `npm run eval:cv-ai`                    | Đo độ chính xác `/parse` trên CV giả trong fixtures (model thật, 8 lượt)          |
| `npm run fixtures:build`                | Sinh lại PDF/DOCX/PNG/JPG trong `fixtures/cv-samples/` (cần macOS và Chrome)      |
| `npm run check`                         | Cổng kiểm tra cuối mỗi phase: lint, format, typecheck, test, test tích hợp, build |

## Cấu trúc

```
apps/api/            Express 5: src/{app,server,container}.ts, config/, middleware/, db/ (Drizzle), lib/
  src/ai/                   gọi model (gateway, retry, mức suy nghĩ, provider)
  src/prompts/              prompt + PROMPT_VERSION + CHANGELOG
  src/features/             endpoint /api/cv-ai/* và /api/cv-drafts
  drizzle/                  migration SQL
apps/web/            Next.js 16 (App Router), Tailwind 4, shadcn/ui
  src/app/api/[...path]/    BFF: chuyển request sang api, gắn khóa dịch vụ ở phía server
  src/components/editor/    trình soạn CV (tab, form, lưu bản nháp)
  src/components/cv-ai/     component AI chép sang dự án khác được (xem INTEGRATION.md §7)
  src/components/preview/   bản xem trước A4 với 4 mẫu, dùng cho cả Xuất PDF
packages/cv-schema/  CvSchema, nhãn vi/en, định dạng ngày/SĐT, mã lỗi chung, CV mẫu
fixtures/cv-samples/ CV giả (PDF, DOCX, TXT, PNG, JPG) và đáp án, dùng cho test, e2e và eval
scripts/             build-fixtures.mjs (sinh lại fixtures)
docker/              script khởi tạo Postgres (tạo database test)
e2e/                 E2E trình duyệt (Chrome DevTools Protocol), ảnh chụp ở e2e/output/
docs/cv-assist/      SPEC, PLAN, INTEGRATION
```

## Ghi chú phiên bản

- **TypeScript 6.0.3**, chưa lên 7.x: `typescript-eslint` mới hỗ trợ tới TypeScript < 6.1.
- **ESLint 9.39.5**, chưa lên 10: `eslint-config-next` kéo theo `eslint-plugin-react`, `eslint-plugin-import` và `eslint-plugin-jsx-a11y`, ba plugin này chưa khai báo hỗ trợ ESLint 10. npm cảnh báo ESLint 9 đã hết hỗ trợ; ESLint chỉ dùng lúc phát triển, sẽ nâng cấp khi các plugin hỗ trợ.
- Next.js 16 kèm tài liệu ngay trong `node_modules/next/dist/docs/`. Khi sửa code web, đọc phần docs này vì API đã khác nhiều so với các bản cũ.
