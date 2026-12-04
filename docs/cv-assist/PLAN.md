# cv-assist — Kế hoạch triển khai

> **Trạng thái: đã duyệt ngày 2026-11-29.**
> Yêu cầu gốc: [SPEC.md](SPEC.md), gồm mục 1–9 và mục 10 "Điều chỉnh: dự án độc lập". Khi có mâu thuẫn, mục 10 được ưu tiên.
> Những chỗ plan này đi khác hoặc bổ sung so với SPEC được gom ở [§11](#11-thay-đổi-và-bổ-sung-so-với-spec). Các câu hỏi ở [§12](#12-câu-hỏi-cần-anhchị-trả-lời) đã có câu trả lời.

## Quyết định khi duyệt (2026-11-29)

- **Q1:** dùng `unpdf`.
- **Q2:** dùng API key của một Google Cloud project có bật thanh toán. **Khi chưa có key trả phí thì chỉ test bằng CV giả trong `fixtures/`, tuyệt đối không dùng CV thật.** Quy định này phải ghi trong README và INTEGRATION.md.
- **Q3–Q8:** theo phương án mặc định.
- **§11:** đồng ý cả 12 điểm.
- **Git:**
  - commit đầu tiên chỉ gồm `docs/` và `.gitignore`, message `docs: add cv-assist spec and plan`;
  - từ Phase 0 trở đi, xong mỗi phase thì dừng lại, chỉ commit khi anh/chị nói "commit" và dùng đúng message đã đề xuất;
  - không tự push.
- **Cổng:** web 3001 và Postgres 5433 đặt trong `.env` (`WEB_PORT`, `POSTGRES_PORT`) để đổi được.
- **`.env.example`:** có dòng nhắc đặt ngân sách và cảnh báo chi phí trong Google Cloud Billing.

## Tiến độ

- [x] Phase 0: khung monorepo, docker compose, UI tĩnh (xong 2026-11-29)
- [x] Phase 1: nền tảng backend (provider, schema, prompts, bảng, rate limit, /skills, /improve-text) (xong 2026-12-03, commit `47d21e0`)
- [x] Phase 2: AI hỗ trợ tạo CV (/draft, /summary, /rewrite-bullets và UI gợi ý) (xong 2026-12-03, commit `12f1faa`)
- [x] Phase 2.1: sửa chất lượng nội dung AI theo smoke thật, vài điểm giao diện, đưa E2E vào repo (xong 2026-12-03, commit `78072d0`)
- [x] Phase 3: Up CV có sẵn bằng LLM (/parse, fixtures, màn xem lại; lỗi a, b, c), kèm 4 sửa giao diện (xong 2026-12-03, commit `973942d`)
- [x] Phase 4: Kiểm tra CV và ngôn ngữ CV (điểm bằng code, /review, công tắc vi/en; lỗi d, e), kèm 2 việc tồn đọng và 4 chỉnh sửa sau duyệt (xong 2026-12-04, commit `54a5633`)
- [x] Phase 5: đo lường, quyền riêng tư, tài liệu bàn giao (thống kê `/admin/ai`, `db:prune`, README, INTEGRATION, GO-LIVE) (xong 2026-12-04, commit `6c881c2`)
- [x] Phase 6: so CV với tin tuyển dụng (`/match`) và dịch toàn bộ CV (`/translate-cv`) (xong 2026-12-04, commit `a001471`)
- [x] Phase 7: rà soát toàn bộ, tài liệu bàn giao, ảnh chụp màn hình, phát hành `v0.1.0` (xong 2026-12-04, commit `7bab578` và bản kiểm lại `chore: verify and complete Phase 7`)
- [x] v0.1.1: bản sửa theo quyết định cho REVIEW.md: D2–D6 đã sửa (S10–S14: `NODE_ENV` bắt buộc, số năm dạng khoảng ở `/match` và `/review`, response sai schema trả 500 và hoàn lượt, tên riêng của `/translate-cv` vào `<user_data>`, khóa đăng nhập và CSP cho `/admin/ai`), D8 (cùng cách D3 cho `/draft` và `/summary`); D1, D7 ghi vào GO-LIVE (xong 2026-12-04, tag `v0.1.1`)

## Việc tồn đọng

| Việc | Sẽ làm ở | Ghi chú |
|---|---|---|
| ~~Nền cột phụ ở hai mẫu 2 cột (Hiện đại, Sáng tạo) không kéo hết trang 2 khi CV dài hơn 1 trang~~ | **Xong ở Phase 4** | Khối nền `position: fixed` chỉ hiện khi in (Chrome vẽ lại ở mọi trang), nằm dưới nội dung. Mỗi trang in đều có lề trên/dưới (`box-decoration-break: clone`). Đã in PDF thật bằng Chrome và xem từng trang. |
| ~~Màn xem lại khi tải CV: ngày sinh hiện `1998-02-14`, SĐT hiện `+84912345678`~~ | **Xong ở Phase 4** | Chỉ đổi cách hiển thị: ngày sinh dd/mm/yyyy, SĐT nhóm số như bản xem trước. Dữ liệu lưu giữ nguyên. |
| Nâng lên ESLint 10 | Khi `eslint-config-next` hỗ trợ | Hiện bị chặn vì `eslint-plugin-react`, `eslint-plugin-import`, `eslint-plugin-jsx-a11y` còn khai báo peer ESLint ≤ 9. Kiểm tra lại đầu mỗi phase. |
| ~~Thanh công cụ trình soạn bị tràn ở màn rộng khoảng 1000px~~ | **Xong ở Phase 2** | Mẫu CV và ngôn ngữ thu gọn; CV mẫu và "Up CV có sẵn" vào menu "⋯". Ở 1000px "Lưu bản nháp" và "Xuất PDF" cùng một hàng (kiểm bằng trình duyệt). |
| ~~Dãy tab xuống 2–3 dòng~~ | **Xong ở Phase 2** | Một hàng cuộn ngang; tab vừa chọn tự cuộn vào tầm nhìn. Kiểm ở 1280px, 1000px và 390px. |
| ~~Nút "Lưu bản nháp" đang tắt~~ | **Xong ở Phase 2** | Xem ghi chú Phase 2. |
| ~~Mục Ngoại ngữ (IELTS, TOEIC…)~~ | **Xong ở Phase 2** | Làm theo đề xuất dưới đây (đã duyệt), mức trình độ đổi theo yêu cầu khi duyệt. |
| ~~Placeholder `[…]` dễ bị bỏ sót khi xuất PDF~~ | **Xong ở Phase 3** | Tô vàng trong ô nhập và bản xem trước (không in ra PDF); "Xuất PDF" hỏi lại khi còn placeholder. Phase 4: `/review` phải có check "không còn placeholder" (xem §4.10). |
| ~~Cảnh báo "Blocked aria-hidden…" khi mở menu Cải thiện~~ | **Xong ở Phase 3** | Menu dùng `modal={false}`; E2E bật lớp trợ năng của Chrome và đếm cảnh báo console (phải bằng 0). |
| ~~Dòng trạng thái "Có thay đổi chưa lưu" bị cắt ở 390px~~ | **Xong ở Phase 3** | Trạng thái xuống dòng riêng; nút lưu có chấm cam khi còn thay đổi. |
| ~~Thanh "Đã dùng gợi ý của AI" thiếu nút Hoàn tác~~ | **Xong ở Phase 3** | Nút Hoàn tác luôn có trên thanh (cả 1280px và 390px). |
| ~~Kịch bản E2E trình duyệt chạy lại được~~ | **Xong ở Phase 2.1** | `npm run e2e` (`e2e/editor-flow.mjs`, Chrome DevTools Protocol, không thêm thư viện). Chưa nằm trong `npm run check` vì cần web đang chạy. Nếu cần chạy trong CI thì xin duyệt Playwright. |

**Mục Ngoại ngữ** (đã duyệt và làm ở Phase 2):

- **Schema:** thêm trường `languages[]` vào `CvSchema` theo đúng JSON Resume, mỗi phần tử gồm:
  - `language`: tên ngoại ngữ, ví dụ "Tiếng Anh";
  - `fluency`: trình độ, dạng enum `basic | conversational | intermediate | fluent | native` (Cơ bản, Giao tiếp, Khá, Thành thạo, Bản ngữ / Basic, Conversational, Intermediate, Fluent, Native), có thể để trống;
  - `certificate`: chứng chỉ kèm điểm, dạng chữ tự do, ví dụ "IELTS 7.0" hoặc "TOEIC 850" (đây là trường mở rộng, không có trong JSON Resume).
- **Bỏ nhóm kỹ năng `language`:** dữ liệu cũ thuộc nhóm này tự chuyển sang `languages[]` khi đọc bản nháp (`upgradeLegacyCv` trong package).
- **Vị trí trên giao diện:** một khối "Ngoại ngữ" trong **tab Kỹ năng**, không thêm tab mới. Danh sách tab của vnejob vẫn giữ nguyên, và trên CV, ngoại ngữ thường được xem như một loại kỹ năng.
- **Bản xem trước / PDF:** một mục riêng "NGOẠI NGỮ / LANGUAGES".
- **Tránh nhập trùng:** IELTS/TOEIC ghi ở `certificate` của ngoại ngữ, không nhập lại ở tab Chứng chỉ (giao diện có gợi ý điều này).

---

## 1. Hiện trạng

### 1.1 Repo

- `cv-assist/` là thư mục mới. Đã chạy `git init` (nhánh `main`), chưa có commit nào. Hiện chỉ có `docs/cv-assist/SPEC.md` và file này.
- Không có mã nguồn vnejob. Vì vậy không có model CV, bộ bóc tách, xác thực hay migration nào để kế thừa. Plan này thiết kế mới toàn bộ. Bảng "map schema hiện có sang Zod" ở mục 9.3 của SPEC được thay bằng bản thiết kế schema ([§3](#3-thiết-kế-schema-cv-packagescv-schema)). Phần map sang dữ liệu thật của vnejob sẽ nằm trong `INTEGRATION.md`.
- Mục 1 của SPEC (màn hình và lỗi a–e trên site vnejob) là đặc tả để bản demo mô phỏng và để fixtures tái hiện lỗi.

### 1.2 Môi trường máy (kiểm tra ngày 2026-11-29)

| Công cụ | Phiên bản / trạng thái | Ghi chú |
|---|---|---|
| Node.js | 22.22.2 (qua nvm) | Đạt yêu cầu của `ai` (>=22), `vitest` (^22.12), `eslint` (^22.13). Repo sẽ có `.nvmrc` = 22. |
| npm | 10.9.7 | Có hỗ trợ workspaces. |
| Docker / Compose | 28.5.1 / v2.40.2 (Docker Desktop, arm64) | Daemon đang chạy. |
| git | 2.49.0 | |
| Google Chrome | Có | Dùng chế độ headless để sinh fixture PDF và PNG. |
| `textutil`, `zip` | Có (có sẵn trên macOS) | Dùng để sinh fixture DOCX. |
| Cổng 5432 | Trống | Vẫn map Postgres ra **5433**, vì trên máy có bộ cài PostgreSQL 17 có thể được bật sau này. |
| Cổng 3000 | **Đang bị một tiến trình node khác chiếm** | Web chạy cổng **3001**, api chạy **4000**. Cả hai đổi được qua env. |

### 1.3 Phiên bản thư viện (npm registry, 2026-11-29)

| Gói | Bản mới nhất | Sẽ dùng | Ghi chú |
|---|---|---|---|
| `ai` | 7.0.184 | ^7.0.184 | Đã đọc type definitions, xem §1.4. |
| `@ai-sdk/google` / `openai` / `anthropic` | 4.0.128 / 4.0.125 / 4.0.111 | như cột trái | Cùng dùng provider spec V4 với `ai` 7. Key đọc từ `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`. |
| `zod` | 4.6.7 | ^4.6 | `ai` cần zod ^3.25.76 hoặc ^4.1.8; `zod-openapi` cần zod 4. |
| `typescript` | 7.0.2 | **6.0.3** | `typescript-eslint` hiện chỉ hỗ trợ TS từ 4.8.4 đến dưới 6.1.0. Lên TS 7 khi `typescript-eslint` hỗ trợ. |
| `next` / `react` | 16.4.6 / 19.3.1 | như cột trái | App Router. |
| `tailwindcss` / CLI `shadcn` | 4.3.5 / 4.23.1 | như cột trái | |
| `express` / `multer` | 5.3.0 / 2.5.0 | như cột trái | Express 5 tự bắt lỗi của handler async. |
| `drizzle-orm` / `drizzle-kit` / `pg` | 0.45.4 / 0.31.11 / 8.23.1 | như cột trái | |
| `mammoth` | 1.13.0 | như cột trái | |
| `vitest` | 5.1.2 | như cột trái | |
| `eslint` / `eslint-config-next` | 10.x / 16.4.6 | **9.39.5** / 16.4.6 | Plugin của `eslint-config-next` chưa khai báo hỗ trợ ESLint 10 (xem ghi chú Phase 0). |
| `zod-openapi` | 6.0.3 | như cột trái | Sinh OpenAPI từ `.meta()` có sẵn trong Zod 4, nên package schema không cần phụ thuộc thư viện OpenAPI nào. |
| Image Postgres | `pgvector/pgvector` có tag pg14 đến pg19 | `pg18` | Chọn bản ổn định đã ra lâu, thay vì pg19 mới nhất. |

### 1.4 AI SDK v7: những gì đã kiểm tra trực tiếp trong `ai@7.0.184`

- `Output.object({ schema })` dùng được, cùng với `Output.array`, `choice`, `json`, `text`. Truyền vào `generateText`/`streamText` qua tham số `output`.
- `generateObject` và `streamObject` được đánh dấu `@deprecated Use generateText with an output setting instead`, nên không dùng.
- Tham số `system` cũng đã deprecated và được thay bằng **`instructions`**. Mọi prompt sẽ dùng `instructions`.
- Có tham số `timeout` (số mili giây hoặc `{ totalMs, stepMs }`) và `abortSignal`.
- `streamText(...).pipeTextStreamToResponse(res)` dùng cho Express. Nếu cần stream dữ liệu có cấu trúc thì có `partialOutputStream`.
- `usage.inputTokens` và `usage.outputTokens` dùng để ghi log.
- Entry `ai/test` có `MockLanguageModelV4`, nên test không cần gọi mạng.

### 1.5 Model mặc định đề xuất

Model chỉ khai báo trong `.env.example`, không hardcode trong code. Theo [docs Gemini API](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash) hiện hành:

- ~~`CV_AI_MODEL=gemini-3.8-flash`~~ → **đổi thành `gemini-3.5-flash-lite` ngày 2026-12-03** sau khi đo thật với key miễn phí (xem "Đo model" ở Phase 1): các model Flash lớn hơn đều báo 503 hoặc không trả lời. Khi có key trả phí, đo lại bằng `npm run cv-ai:probe` rồi cân nhắc model mạnh hơn.
- `CV_AI_MODEL_FAST=gemini-3.5-flash-lite`: thuộc [thế hệ trước](https://ai.google.dev/gemini-api/docs/whats-new-gemini-3.6), vẫn được hỗ trợ cho production; rẻ và nhanh.
- Không chọn [`gemini-4-argon`](https://ai.google.dev/gemini-api/docs/models/gemini-4-argon). Đây là model suy luận cao cấp, thừa sức và đắt so với bài toán CV. Giá khuyến mãi của nó cũng hết hạn ngày 30/11/2026.
- Nếu đổi provider: Anthropic dùng `claude-sonnet-5-5` và `claude-haiku-5-5`. Với OpenAI thì tra docs tại thời điểm cấu hình.
- Phase 1 thêm script `npm run cv-ai:check`: gọi thử một request rất nhỏ để xác nhận key và tên model còn dùng được.

---

## 2. Kiến trúc

```
Trình duyệt (apps/web, React)
   │  fetch /api/...  (cùng origin, không mang khóa nào)
   ▼
Next.js route handlers (BFF, chạy phía server)   ← gắn x-api-key và x-user-id
   │  JSON / multipart / text stream
   ▼
apps/api (Express 5)   /api/cv-ai/*   /api/cv-drafts/* (chỉ cho demo)
   ├─ auth → feature flag → validate Zod → rate limit → cache → LLM → ghi log
   ├─ prompts/ + AI SDK  ──►  Gemini (mặc định) | OpenAI | Anthropic
   └─ Drizzle  ──►  PostgreSQL 18 + pgvector (docker compose)

packages/cv-schema: schema Zod dùng chung cho web, api và sau này cho vnejob
```

- **Khi vnejob tích hợp:** backend của vnejob thay vai trò BFF của Next.js. Backend đó gọi thẳng apps/api với `x-api-key` và truyền id người dùng vnejob qua `x-user-id`.
- Chỉ apps/api giữ API key của provider LLM. Khóa dịch vụ (`x-api-key`) chỉ nằm trong env phía server của apps/web, không có tiền tố `NEXT_PUBLIC_`.

---

## 3. Thiết kế schema CV (packages/cv-schema)

### 3.0 Nguyên tắc

- **Tên trường theo JSON Resume** khi có trường tương đương. Trường mở rộng được ghi rõ là "mở rộng".
- **Chỉ một `CvSchema` cho bản nháp.** Mọi trường chữ đều được phép rỗng, vì người dùng đang soạn dở. Tính đầy đủ và hợp lệ do /review chấm. Giới hạn độ dài và số phần tử khai báo ngay trong schema, nên vừa dùng để validate ở API, vừa làm `maxLength` cho form.
- **Mỗi phần tử mảng có `id`** (UUID, client tạo). Id này dùng làm key React, để gộp dữ liệu khi Up CV, để hoàn tác và làm đường dẫn trường.
- **Ngày tháng** có kiểu `PartialDate` nhận `"YYYY"`, `"YYYY-MM"` hoặc `"YYYY-MM-DD"`. Việc đang làm thì đặt `isCurrent: true` và để trống `endDate`.
- **Số điện thoại** lưu theo E.164 (`+84…`). Bản xem trước định dạng theo ngôn ngữ CV: tiếng Việt hiện `0912 345 678`, tiếng Anh hiện `+84 912 345 678`.
- **Schema đầu ra của LLM tách riêng.** Các schema này đơn giản hơn (không có id, không có regex, chuỗi được phép null) và nằm trong `apps/api` cạnh prompt. Code sẽ chuyển chúng sang `CvSchema` rồi chuẩn hóa. Lý do: structured output của các provider chỉ hỗ trợ một phần JSON Schema. Đây là schema nội bộ, không phải I/O của endpoint, nên không trái nguyên tắc "một nguồn schema".

### 3.1 Gốc `Cv`

| Trường | Kiểu | Ứng với tab/màn | JSON Resume | Ghi chú |
|---|---|---|---|---|
| `schemaVersion` | `1` | – | `meta.version` | Dùng cho migrate dữ liệu nháp sau này. |
| `language` | `"vi" \| "en"` | Thiết lập trong trình soạn | mở rộng | Quyết định tiêu đề mục trong bản xem trước/PDF và ngôn ngữ đầu ra của AI. |
| `template` | `"modern" \| "professional" \| "creative" \| "ats"` | Màn chọn mẫu | mở rộng | Lần lượt là Hiện đại, Chuyên nghiệp, Sáng tạo, Tiêu chuẩn ATS. |
| `target` | `{ industry, specialization, yearsOfExperience }` | Màn định hướng | mở rộng | Đầu vào cho AI. `yearsOfExperience`: số nguyên 0–50. |
| `basics` | `Basics` | Cá nhân | `basics` | §3.2 |
| `work[]` | `Work` (tối đa 20 mục) | Kinh nghiệm | `work` | §3.3 |
| `education[]` | `Education` (tối đa 10) | Học vấn | `education` | |
| `skills[]` | `Skill` (tối đa 100) | Kỹ năng | `skills` (đổi dạng) | §3.5 |
| `certificates[]` | `Certificate` (tối đa 30) | Chứng chỉ | `certificates` | |
| `awards[]` | `Award` (tối đa 30) | Giải thưởng | `awards` | |
| `projects[]` | `Project` (tối đa 20) | Dự án | `projects` | |
| `activities[]` | `Activity` (tối đa 20) | Hoạt động | `volunteer` (đổi tên) | Gồm cả hoạt động ngoại khóa và tình nguyện. |
| `interests[]` | `Interest` (tối đa 20) | Sở thích | `interests` | |

### 3.2 `basics`: tab Cá nhân

| Nhãn UI | Trường | Kiểu / ràng buộc | JSON Resume | Gửi cho LLM? |
|---|---|---|---|---|
| Họ và tên | `name` | chuỗi ≤ 100 | `basics.name` | Không |
| Ngày sinh | `dateOfBirth` | `"YYYY-MM-DD"` hoặc rỗng | mở rộng | **Không bao giờ** |
| Chức danh | `label` | ≤ 100 | `basics.label` | Có |
| Giới tính | `gender` | `"male" \| "female" \| "other" \| null` | mở rộng | **Không bao giờ** |
| Email | `email` | ≤ 254, kiểm tra hợp lệ ở /review | `basics.email` | Không |
| Số điện thoại | `phone` | chuỗi, chuẩn hóa về E.164 | `basics.phone` | Không |
| Địa chỉ | `location.address`, `location.city`, `location.countryCode` | ≤ 200 / ≤ 100 / mặc định `"VN"` | `basics.location` | Chỉ gửi `city` |
| Ảnh đại diện | `image` | URL hoặc data URL ≤ 300 KB (client thu nhỏ bằng canvas) | `basics.image` | **Không bao giờ** |
| Mục tiêu nghề nghiệp | `summary` | ≤ 2000 | `basics.summary` | Có |
| Website / LinkedIn (tùy chọn) | `url`, `profiles[{network, url}]` | ≤ 300 | `basics.url`, `basics.profiles` | Không |

### 3.3 `work[]`: tab Kinh nghiệm

`id`, `name` (Công ty, ≤ 150), `position` (Vị trí, ≤ 150), `location?`, `startDate`, `endDate`, `isCurrent` (mở rộng), `summary` (Mô tả tự do, ≤ 3000), `highlights[]` (gạch đầu dòng, mỗi gạch ≤ 300 ký tự, tối đa 15), `url?`.
Gợi ý "Viết lại thành gạch đầu dòng" đọc `summary` (hoặc `highlights` nếu đã có) và đề xuất bộ `highlights` mới.

### 3.4 Các tab còn lại

| Tab | Trường (tên JSON Resume nếu có) |
|---|---|
| Học vấn | `id`, `institution` (Trường), `area` (Chuyên ngành), `studyType` (Bằng cấp: Cử nhân, Kỹ sư…), `startDate`, `endDate`, `isCurrent`, `score` (GPA dạng chuỗi, ví dụ "3.6/4"), `summary` |
| Chứng chỉ | `id`, `name`, `issuer`, `date`, `url?`, `credentialId?` (mở rộng) |
| Giải thưởng | `id`, `title`, `awarder`, `date`, `summary` |
| Dự án | `id`, `name`, `role` (mở rộng; JSON Resume có `roles[]`), `entity` (Khách hàng/Tổ chức), `startDate`, `endDate`, `isCurrent`, `description`, `highlights[]`, `keywords[]` (công nghệ), `url?` |
| Hoạt động | `id`, `organization`, `position` (Vai trò), `startDate`, `endDate`, `isCurrent`, `summary`, `highlights[]` |
| Sở thích | `id`, `name` |

### 3.5 `skills[]`: đổi dạng so với JSON Resume

JSON Resume nhóm kỹ năng theo dạng `{ name: "Nhóm", keywords: [...] }`. Ở đây dùng **danh sách phẳng có `category`**, vì chip gợi ý cần thêm từng kỹ năng, chống trùng và xóa từng cái:

`{ id, name (≤ 80), category: "professional" | "tools" | "soft" | "language" | "other", level?: "basic" | "intermediate" | "advanced" | "expert" }`

AI chỉ gợi ý ba nhóm `professional`, `tools` và `soft`. Nhóm `language` (ngoại ngữ) và `other` để người dùng tự nhập. Khi cần xuất ra JSON Resume thì gom lại theo `category`.

### 3.6 Nhãn mục theo ngôn ngữ (sửa lỗi e)

Package xuất `SECTION_LABELS[language][section]`. Bản xem trước, trang in PDF và sau này vnejob đều dùng chung bộ nhãn này.

| Mục | vi | en |
|---|---|---|
| summary | MỤC TIÊU NGHỀ NGHIỆP | CAREER OBJECTIVE |
| work | KINH NGHIỆM LÀM VIỆC | WORK EXPERIENCE |
| education | HỌC VẤN | EDUCATION |
| skills | KỸ NĂNG | SKILLS |
| certificates | CHỨNG CHỈ | CERTIFICATIONS |
| awards | GIẢI THƯỞNG | AWARDS |
| projects | DỰ ÁN | PROJECTS |
| activities | HOẠT ĐỘNG | ACTIVITIES |
| interests | SỞ THÍCH | INTERESTS |

Package cũng có nhãn phụ theo ngôn ngữ: "Hiện tại"/"Present", tên nhóm kỹ năng, "Ngày sinh"/"Date of birth", cách viết tháng ("03/2021" và "Mar 2021").
**Tên tab trong trình soạn** là chữ của giao diện, nên luôn bằng tiếng Việt. Tên tab lấy từ một mảng hằng duy nhất, viết hoa chữ cái đầu đồng nhất: Cá nhân, Kinh nghiệm, Học vấn, Kỹ năng, **Chứng chỉ**, Giải thưởng, Dự án, Hoạt động, Sở thích, Xem trước. Việc này sửa lỗi d.

### 3.7 Bảo vệ dữ liệu khi gửi cho LLM

- `toCompactCv(cv)` bỏ đi `name`, `dateOfBirth`, `gender`, `email`, `phone`, `location.address`, `image`, `url` và `profiles`, đồng thời cắt bớt mảng dài. Hàm này dùng cho /summary và cho phần LLM của /review.
- Chỉ /parse gửi nguyên tài liệu cho model, vì không làm khác được. Trước khi upload phải hiện dòng xin đồng ý.

### 3.8 Đường dẫn trường

Đường dẫn trường viết dạng chấm, theo chỉ số: `basics.email`, `work.1.highlights.2`. Hàm `fieldPathToSection(path)` trả về tab tương ứng. /review dùng hàm này để trả `field`, frontend dùng để nhảy tới tab và focus đúng ô. Màn xem lại của /parse cũng dùng nó để đánh dấu trường chưa chắc.

### 3.9 Schema I/O của endpoint

Mọi schema đều nằm trong `packages/cv-schema/src/api/`. Header chung:

- request: `x-api-key`, `x-user-id`;
- response: `x-cv-ai-request-id`, `x-cv-ai-quota-remaining`.

| Endpoint | Request | Response | Khác so với SPEC |
|---|---|---|---|
| `POST /api/cv-ai/draft` | `{industry, specialization, yearsOfExperience, template, language}` | `{requestId, titles[], summaries[2–3], skills{professional[], tools[], soft[]}, certifications[{name, issuer?}]}` | Thêm `requestId` |
| `POST /api/cv-ai/skills` | `{industry, specialization, yearsOfExperience, language, existingSkills[] (≤ 100)}` | `{requestId, professional[], tools[], soft[], cached}` | Thêm `requestId`, `cached` |
| `POST /api/cv-ai/summary` (stream) | `{cv: CvCompact, targetTitle, tone: "professional" \| "friendly" \| "confident", language}` | `text/plain` stream; `requestId` gửi qua header | – |
| `POST /api/cv-ai/rewrite-bullets` | `{section: "experience" \| "project", title, organization, text (≤ 3000), language}` | `{requestId, bullets[], hasPlaceholders}` | Thêm `requestId` |
| `POST /api/cv-ai/improve-text` | `{text (≤ 3000), action: "fix" \| "professional" \| "shorten" \| "translate", language}` | `{requestId, text}` | Với `translate`, `language` là **ngôn ngữ đích** |
| `POST /api/cv-ai/review` | `{cv: Cv}` | `{score, checks[{id, passed, message, field}], suggestions[{message, field?, example?}], aiStatus, requestId?}` | Mỗi gợi ý là một object; `aiStatus` (§4.10) |
| `POST /api/cv-ai/parse` | multipart: `file` (≤ 5 MB), `consent=true` | `{requestId, cv, warnings[{code, message, field?}], detectedLanguage, uncertainFields[{field, reason}]}` | Thêm `consent`, `uncertainFields`, `requestId` |
| `POST /api/cv-ai/feedback` | `{requestId, accepted, item?}` | `204` | Thêm `item` để biết gợi ý nào trong một response được dùng (ví dụ `summaries.1`) |
| `GET/POST/PUT/DELETE /api/cv-drafts[/:id]` | `{title?, cv}` | `{id, title, cv, updatedAt}` | Chỉ dùng cho demo |
| `GET /health`, `GET /api/cv-ai/openapi.json` | – | – | Phục vụ vận hành và bàn giao |

---

## 4. Backend (apps/api)

### 4.1 Thứ tự xử lý

`requestId` → `auth` → `aiEnabled` (chỉ áp cho `/api/cv-ai/*`) → giới hạn kích thước body (JSON 256 KB, upload 5 MB) → validate Zod → handler.
Bên trong handler: giữ lượt (rate limit) → tra cache → gọi LLM có timeout → chuẩn hóa đầu ra → ghi log vào `cv_ai_requests` → trả kết quả.

### 4.2 Xác thực service-to-service

- Đọc `x-api-key` và so với `CV_AI_SERVICE_API_KEY` bằng `crypto.timingSafeEqual`. Sai hoặc thiếu khóa thì trả `401 UNAUTHORIZED`.
- `x-user-id` bắt buộc, ≤ 128 ký tự, chỉ gồm `[A-Za-z0-9_.:-]`. Sai thì trả `400`.
- Không bật CORS, vì apps/api chỉ nhận request từ server.
- Bản demo tạo người dùng giả: BFF đặt cookie httpOnly `cv_demo_uid` (UUID ngẫu nhiên) ở lần gọi đầu, rồi gửi giá trị đó qua `x-user-id`.
- Ai có khóa dịch vụ thì có thể truyền bất kỳ `x-user-id` nào. Với mô hình service-to-service thì điều này chấp nhận được, nhưng sẽ ghi rõ trong INTEGRATION.md.

### 4.3 Định dạng lỗi

Lỗi trả về theo dạng `{ error: { code, message } }`. `message` viết bằng tiếng Việt, hiển thị thẳng cho người dùng được. Frontend dựa vào `code` để xử lý.

| HTTP | `code` | `message` (mẫu) |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Dữ liệu gửi lên không hợp lệ. |
| 400 | `CONSENT_REQUIRED` | Bạn cần đồng ý cho phép xử lý dữ liệu trước khi tải CV lên. |
| 401 | `UNAUTHORIZED` | Yêu cầu không được xác thực. |
| 413 | `INPUT_TOO_LONG` / `FILE_TOO_LARGE` | Nội dung quá dài… / File vượt quá 5 MB. |
| 415 | `UNSUPPORTED_FILE` | Chỉ hỗ trợ PDF, DOCX, TXT, PNG, JPG. |
| 422 | `FILE_UNREADABLE` / `TOO_MANY_PAGES` | Không đọc được file (bị hỏng hoặc có mật khẩu). / CV dài quá 5 trang. |
| 429 | `RATE_LIMITED` | Bạn đã dùng hết N lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00. Response có thêm `resetAt`. |
| 502 | `AI_PROVIDER_ERROR` / `AI_OUTPUT_INVALID` | Dịch vụ AI đang gặp sự cố, vui lòng thử lại. |
| 503 | `AI_BUSY` *(thêm ở Phase 1)* | Dịch vụ AI đang quá tải hoặc đã chạm giới hạn số lượt mỗi phút. Vui lòng thử lại sau ít phút. Có header `Retry-After` và `details.retryAfterSeconds` nếu provider cho biết. |
| 503 | `AI_DISABLED` | Tính năng AI đang tạm tắt. |
| 504 | `AI_TIMEOUT` | AI phản hồi quá lâu, vui lòng thử lại. |

### 4.4 Rate limit (lưu trong Postgres, không dùng Redis)

- Dùng bảng `cv_ai_usage_daily(user_id, day, count)`, khóa chính là `(user_id, day)`. Lượt được giữ bằng **một câu lệnh nguyên tử**:
  `INSERT … VALUES ($user, $day, 1) ON CONFLICT (user_id, day) DO UPDATE SET count = count + 1 WHERE cv_ai_usage_daily.count < $limit RETURNING count`.
  Không có dòng nào trả về nghĩa là đã hết lượt, trả `429`. Cách này không bị lệch khi nhiều request chạy đồng thời.
- `day` tính theo múi giờ `Asia/Ho_Chi_Minh`.
- Lần tra trúng cache không tính lượt.
- Lỗi do provider thì hoàn lại lượt: `AI_BUSY`, `AI_PROVIDER_ERROR`, `AI_OUTPUT_INVALID`, `AI_TIMEOUT`.
- Lỗi validate không tính lượt, vì bước validate chạy trước bước giữ lượt.
- Mặc định mọi tính năng dùng chung một hạn mức `CV_AI_DAILY_LIMIT_PER_USER`, mỗi lần gọi tính 1 lượt (xem câu hỏi Q4).
- Request bị chặn vẫn ghi vào `cv_ai_requests` với `status = 'rate_limited'` để thống kê.

### 4.5 Cache (/skills)

- `key = sha256(JSON chuẩn hóa {feature, industry, specialization, yearsBucket, language, PROMPT_VERSION, model})`.
  - Ngành và chuyên môn được chuẩn hóa trước khi băm: NFC, viết thường, trim, gộp khoảng trắng.
  - `yearsBucket` chia thành `none`, `lt1`, `1-2`, `3-5`, `6-10`, `10+`, khớp 6 lựa chọn "Năm kinh nghiệm" trên giao diện. Prompt cũng chỉ dùng nhóm này, nên kết quả cache đúng cho mọi số năm trong cùng nhóm.
  - Thêm `model` vào khóa so với SPEC, để đổi model thì không trả lại kết quả của model cũ.
- `existingSkills` **không** nằm trong khóa. Kết quả cache được lọc bỏ các kỹ năng người dùng đã có (so khớp không phân biệt hoa thường), nhờ vậy tỉ lệ trúng cache cao hơn.
- TTL là `CV_AI_CACHE_TTL_DAYS` (mặc định 30 ngày). Bản ghi quá hạn được ghi đè bằng upsert. Mỗi lần trúng cache thì `hit_count + 1`.
- `params` jsonb chỉ chứa ngành, chuyên môn, nhóm năm và ngôn ngữ, không có thông tin cá nhân.

### 4.6 Log và đo lường

- Bảng `cv_ai_requests` có một dòng cho mỗi lần gọi AI. `id` của dòng này cũng là `requestId` trả về cho client.
  - `status`: `success | cache_hit | error | rate_limited`.
  - `error_code` dùng mã ở §4.3.
  - Với stream, dòng log được ghi trong `onFinish`, lúc đã có số token.
- Log ra stdout bằng một logger tự viết (`lib/logger.ts`). Logger chỉ nhận các trường meta có trong danh sách cho phép: `feature`, `provider`, `model`, `promptVersion`, `inputTokens`, `outputTokens`, `latencyMs`, `status`, `errorCode`, `requestId`, cùng `method`, `route`, `httpStatus` cho log HTTP.
  Logger **không** nhận body, user id, email, SĐT hay object lỗi thô.
- **Không bao giờ log object lỗi của AI SDK.** `APICallError` chứa `requestBodyValues` (tức toàn bộ prompt, có cả nội dung CV) và `responseBody`. Code chỉ lấy `name`, `statusCode` và `isRetryable`. Sẽ có test kiểm tra rằng email trong fixture không xuất hiện trong log.

### 4.7 Provider và lớp gọi LLM

*(Cập nhật theo code thực tế của Phase 1.)*

- `ai/providers.ts`: `createModelRegistry(env).resolve(tier)` chọn model theo `CV_AI_PROVIDER`, `CV_AI_MODEL` và `CV_AI_MODEL_FAST`. API key được truyền thẳng vào provider. Cách tổ chức tham khảo Reactive Resume, không chép code.
- Env được validate bằng Zod khi khởi động. Nếu `CV_AI_ENABLED=true` mà thiếu key hoặc tên model, server dừng ngay kèm thông báo rõ ràng (không in giá trị key).
- `ai/gateway.ts` là điểm **duy nhất** gọi model:
  - gọi bằng `generateText` + `output: Output.object({ schema })`, truyền `instructions` thay cho `system`;
  - đặt `maxRetries: 0` để dùng lớp retry riêng;
  - trả về `usage` lấy từ `totalUsage`. Token ra gồm cả token suy nghĩ, vì phần này cũng bị tính phí.
- Việc giữ và hoàn lượt nằm ở handler; việc ghi đúng một dòng `cv_ai_requests` nằm ở `features/ai-request.ts`.
- **Retry (`ai/retry.ts`):**
  - áp dụng khi provider trả 429 hoặc 503/529 (quá tải), hoặc 500/502/504 (lỗi tạm thời);
  - thử lại tối đa **2 lần**, backoff 1 giây rồi 2 giây, cộng một khoảng ngẫu nhiên nhỏ;
  - nếu provider gửi thời gian chờ (header `retry-after`, hoặc `retryDelay` trong body lỗi của Gemini) thì chờ theo thời gian đó;
  - nếu thời gian chờ đề xuất dài hơn 8 giây thì báo lỗi ngay, không giữ người dùng chờ;
  - vẫn lỗi sau các lần thử thì trả `AI_BUSY` (với 429/503/529) hoặc `AI_PROVIDER_ERROR`, và ghi `error_code` vào `cv_ai_requests`.
- **Mức suy nghĩ (`ai/thinking.ts`):** `/skills` và `/improve-text` dùng mức thấp nhất mà model cho phép. Bảng lấy từ `@ai-sdk/google` 4.0.128:
  - `gemini-3.5-flash-lite` → `thinkingLevel: minimal`;
  - `gemini-3.8-flash` → `low` (model này không có mức `minimal`);
  - Gemini 2.5 → `thinkingBudget` tối thiểu;
  - Anthropic không cần đặt gì; OpenAI chưa cấu hình.
- **Model theo action của `/improve-text`:**
  - `fix` và `shorten` dùng model fast;
  - `professional` và `translate` dùng model main, vì cần chất lượng câu chữ cao hơn.
- **Timeout** (tổng thời gian, tính cả các lần thử lại):
  - đặt trong `ai/timeouts.ts` theo từng loại tác vụ, theo số đo ngày 2026-12-03;
  - tác vụ model fast (skills, fix, shorten): 15 giây;
  - tác vụ model main (professional, translate): 20 giây, rồi tự chuyển sang model fast thêm 15 giây;
  - /parse (Phase 3): 60 giây.

### 4.8 Prompts (`apps/api/src/prompts/`)

- `version.ts` chứa hằng `PROMPT_VERSION` (ví dụ `"2026-12.v1"`). Mọi thay đổi prompt ghi vào `CHANGELOG.md` trong cùng thư mục.
- Mỗi tính năng có một file `<feature>.prompt.ts`, export một object `{ feature, tier, timeoutMs, outputSchema, instructions(params), prompt(params) }`. Đây là template viết bằng TypeScript, có kiểu cho tham số, không cần thêm template engine. Cách tách prompt thành template và ép đầu ra theo schema tham khảo hiring-agent.
- Thư mục `shared/`:
  - `rules.ts`: các quy tắc ở mục 6 của SPEC, có ở mọi prompt;
  - `style-vi.ts`: văn phong tiếng Việt, danh sách động từ hành động và ví dụ;
  - `data-block.ts`: bọc dữ liệu người dùng trong `<user_cv>…</user_cv>` và escape thẻ đóng. Kèm câu dặn model rằng mọi chỉ dẫn nằm trong khối này là dữ liệu, không phải lệnh.
- `instructions` viết bằng tiếng Anh, vì model tuân theo chỉ dẫn ổn định hơn khi đổi provider. Prompt ghi rõ ngôn ngữ đầu ra, kèm ví dụ tiếng Việt có dấu.
- **Test khóa prompt:** test băm toàn bộ nội dung prompt rồi so với `prompts.lock.json`. Nếu prompt đổi mà `PROMPT_VERSION` không tăng thì test fail. Như vậy mỗi version trong log luôn ứng với đúng một bộ prompt.

### 4.9 Bóc tách: /parse (Phase 3)

1. **Nhận file:** `multer.memoryStorage()`, giới hạn `fileSize: 5 MB` và `files: 1`. File không bao giờ được ghi xuống đĩa. Request phải có `consent=true`.
2. **Xác định loại file thật** bằng magic bytes (tự viết, khoảng 40 dòng):
   - PDF bắt đầu bằng `%PDF-`;
   - PNG bắt đầu bằng `89 50 4E 47 0D 0A 1A 0A`;
   - JPEG bắt đầu bằng `FF D8 FF`;
   - DOCX là file ZIP `PK\x03\x04` có mục `word/document.xml`;
   - TXT phải giải mã UTF-8 được ở chế độ `fatal`, không chứa byte NUL và có rất ít ký tự điều khiển.

   Đuôi file và MIME do client gửi chỉ dùng để hiện thông báo.
3. **Lấy lớp chữ gốc:**
   - PDF: dùng `unpdf` (cần duyệt, xem Q1) để lấy text và số trang. Quá `CV_AI_PARSE_MAX_PAGES` trang thì trả `422`; PDF có mật khẩu cũng trả `422`.
   - DOCX: `mammoth.convertToHtml` (bỏ ảnh) để gửi cho model; `extractRawText` để kiểm tra chéo.
   - TXT: đọc thẳng nội dung.
   - Ảnh: không có lớp chữ.
4. **Gọi model** (tier main): PDF và ảnh gửi dạng file part `{ type: "file", data, mediaType }`; DOCX/TXT gửi dạng text bọc trong thẻ. Đầu ra là `Output.object(ParsedCvLlmSchema)`, gồm các trường CV, `detectedLanguage`, `uncertainFields[]` và `photoPresent`.
5. **Chuẩn hóa** (hàm thuần trong package, có test):
   - `cleanText` (sửa lỗi b):
     - xóa ký tự vùng Private Use U+E000–U+F8FF và vùng PUA bổ sung U+F0000–U+10FFFF;
     - xóa U+FFFD, ký tự điều khiển (trừ `\n` và `\t`) và ký tự độ rộng 0;
     - chuẩn hóa NFC và gộp khoảng trắng.
   - `unwrapLines` cho các ô văn bản dài (sửa lỗi c):
     - nối một dòng với dòng sau khi dòng đó không kết thúc bằng `.!?:;…`, dòng sau không mở đầu bằng ký hiệu gạch đầu dòng, và dòng sau bắt đầu bằng chữ thường (`\p{Ll}`) hoặc chữ số;
     - với CV tiếng Anh, nối luôn từ bị ngắt bằng gạch nối;
     - với các trường gạch đầu dòng, tách theo các ký hiệu `• ● ▪ - * – + ✓ 1.` rồi nối dòng trong từng gạch.
   - Ngày tháng:
     - đọc được "Tháng 3/2021", "T3/2021", "03/2021", "3-2021", "2021.03", "Mar 2021" và "March 2021";
     - "Hiện tại", "Nay", "Present", "Now" thì đặt `isCurrent`;
     - không đọc được thì để trống, ghi vào warning kèm chuỗi gốc.
   - SĐT về dạng `+84`; email chuyển về chữ thường; tạo id cho các phần tử mảng.
6. **Kiểm tra chéo với lớp chữ gốc:**
   - Email/SĐT: phải tìm thấy trong lớp chữ (SĐT so theo dãy chữ số).
     - ~~Nếu không tìm thấy mà lớp chữ có đúng một email/SĐT thì dùng giá trị đó và kèm warning.~~
     - **Đã làm (Phase 3):** không khớp thì để trống, kèm warning (`EMAIL_MISMATCH` / `PHONE_MISMATCH`). Giá trị model đọc ra vẫn hiện ở màn xem lại (`applied: false`).
     - Nếu model không đọc ra mà lớp chữ có đúng một email/SĐT, giá trị đó chỉ được *gợi ý* ở màn xem lại (`applied: false`), không tự điền.
     - Lý do: khi model và lớp chữ không thống nhất thì không đoán thay người dùng.
   - **Địa chỉ (sửa lỗi a):** loại giá trị nếu nó chứa `@`, chứa mẫu tên miền (`gmail.com`, `*.vn`…), trùng với email, SĐT hoặc họ tên, hoặc không có trong lớp chữ (so mờ, bỏ dấu, gộp khoảng trắng). Giá trị bị loại không được điền sẵn; màn xem lại vẫn hiện giá trị gốc với lý do "Địa chỉ có thể bị nhận nhầm".
   - Họ tên và tên công ty phải có trong lớp chữ, nếu không thì đánh dấu chưa chắc, phòng trường hợp model bịa.
   - Với file ảnh thì không có gì để đối chiếu. Họ tên, email, SĐT và địa chỉ đều bị đánh dấu chưa chắc, lý do "Ảnh chụp: không đối chiếu được".
7. **Nhận diện ngôn ngữ:** `detectLanguage(text)` dựa trên tỉ lệ chữ cái riêng của tiếng Việt và từ dừng phổ biến của mỗi ngôn ngữ. Khi không có lớp chữ thì dùng `detectedLanguage` do model trả. Ngôn ngữ nhận diện được đặt vào `cv.language`; người dùng vẫn đổi được ở màn xem lại.
8. Kết quả cuối được validate bằng `CvSchema`. Trường nào không hợp lệ thì bỏ ra và ghi vào `warnings`. Ảnh đại diện không bóc tách; hiện warning "Vui lòng tải lại ảnh đại diện".

### 4.10 Kiểm tra CV: điểm bằng code và /review (Phase 4, đã làm)

**Điểm và các mục kiểm tra** do hàm thuần `reviewCv(cv, {now?})` trong `@cv-assist/cv-schema` tính (`src/review/`). Hàm chạy được trên trình duyệt, nên giao diện tính lại ngay khi người dùng gõ mà không tốn lượt; server dùng đúng hàm đó. Điểm 0–100 = trọng số các mục **đạt** / trọng số các mục **đang áp dụng** × 100 (làm tròn). Trọng số ghi rõ trong `REVIEW_WEIGHTS` (`review/rules.ts`), tổng bằng 100 (có test). **Không mục nào dùng tuổi, ngày sinh, giới tính hay ảnh** (có test: đổi các trường này thì điểm không đổi).

| `id` | Điểm | Điều kiện đạt |
|---|---|---|
| `sections.name` | 6 | Có họ tên. |
| `sections.contact` | 6 | Có email hoặc SĐT. |
| `sections.summary` | 6 | Có mục tiêu nghề nghiệp. |
| `sections.experience` | 8 | Có ít nhất 1 kinh nghiệm hoặc dự án (`yearsOfExperience = 0` thì tính cả hoạt động). |
| `sections.education` | 5 | Có ít nhất 1 học vấn. |
| `sections.skills` | 5 | Có ít nhất 5 kỹ năng. |
| `contact.valid` | 6 | Email đúng định dạng, SĐT Việt Nam hợp lệ (chuẩn hóa về +84). *Không áp dụng* khi chưa có email lẫn SĐT (đã trừ ở `sections.contact`). |
| `summary.length` | 6 | 2–4 câu và 20–130 từ (tách câu có xử lý chữ viết tắt và số thập phân). *Không áp dụng* khi chưa có mục tiêu. |
| `bullets.actionVerb` | 10 | Ít nhất 70% số gạch mở đầu bằng động từ hành động (danh sách vi/en, `classifyBulletStart`). "Tham gia", "Chịu trách nhiệm", "Responsible for", "Helped"… không được tính. *Không áp dụng* khi chưa có gạch nào. |
| `bullets.metrics` | 8 | Ít nhất 30% số gạch có số liệu (số, %, tiền). Placeholder `[X%]` không tính. *Không áp dụng* khi chưa có gạch nào. |
| `bullets.length` | 4 | Mỗi gạch ≤ 220 ký tự; mỗi kinh nghiệm có ít nhất 2 gạch. *Không áp dụng* khi chưa có kinh nghiệm lẫn gạch đầu dòng. |
| `dates.consistent` | 8 | Có ngày; ngày kết thúc sau ngày bắt đầu; không bắt đầu ở tương lai; không kết thúc ở tương lai (trừ học vấn); kinh nghiệm không có ngày kết thúc thì phải tick "đang làm"; các mục ghi cùng một kiểu (tháng/năm hoặc năm). *Không áp dụng* khi chưa có kinh nghiệm, học vấn hay mốc thời gian nào. |
| `text.placeholders` | 8 | Không còn placeholder `[…]` ở **mọi trường** (`findPlaceholders`, cùng hàm với hộp thoại "Xuất PDF"). *Không áp dụng* khi CV chưa đủ nội dung (dưới 10 từ) và chưa có placeholder. |
| `text.clean` | 4 | Không có ký tự lỗi (Private Use, U+FFFD, ▯, □). *Không áp dụng* như trên. |
| `text.language` | 5 | Đoạn văn viết đúng ngôn ngữ CV (`clearTextLanguage`, chỉ kết luận khi rõ ràng). *Không áp dụng* như trên. |
| `length.total` | 5 | Ước tính 0,5–2 trang A4 (`estimatePages`, hiệu chỉnh theo chiều cao in thật của 5 CV × 4 mẫu, sai khoảng 0,1 trang). *Không áp dụng* khi CV chưa đủ nội dung. |

- Mỗi việc cần sửa là một `issues[]` có `field` riêng (ví dụ từng gạch không có động từ), tối đa 8 việc mỗi mục (`issueCount` = tổng số thật); bấm vào là nhảy đúng tab và ô. `message` viết bằng tiếng Việt (chữ của giao diện).
- **Mục không áp dụng** (`applicable: false`, sửa sau khi duyệt Phase 4): chưa có gì để kiểm thì không tính vào điểm và không bị coi là trượt (`passed` luôn false, không có `issues`). 6 mục "Đủ các mục chính" luôn áp dụng, nên thiếu hẳn một phần chỉ bị trừ ở đó, không trừ thêm ở các mục chi tiết. Ví dụ: CV chưa có email lẫn SĐT chỉ mất điểm ở `sections.contact`.
- **CV gần như trống** (`ready: false`: chưa có họ tên, mục tiêu hay mục nào khác): giao diện không hiện điểm (không có huy hiệu đỏ khi mới mở), panel ghi "Điền vài thông tin để xem điểm CV" kèm 3–5 việc nên làm trước (`reviewFirstSteps`, theo thứ tự các mục chính, bấm để tới ô). CV trống vẫn được 0 điểm nếu cần dùng con số.
- `reviewGain(result, id)`: số điểm được cộng nếu sửa đạt một mục (giao diện ghi "+N điểm").
- **`POST /api/cv-ai/review`** (1 lượt mỗi lần bấm "Nhận góp ý từ AI"):
  - vào: `{cv}` (cả CV; ảnh bị bỏ trước khi dùng);
  - server chạy `reviewCv`, rồi gửi cho model **CV đã bỏ thông tin cá nhân** (`renderReviewCv`: không có họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh, đường dẫn). Mỗi dòng có đường dẫn trường thật (`[work.0.highlights.1]`), kèm danh sách mục code đã thấy chưa đạt để model không lặp lại;
  - model trả 3–5 góp ý `{field, message, example}`: lời góp ý bằng tiếng Việt, câu ví dụ bằng ngôn ngữ CV, chỉ dùng dữ kiện có trong CV, cần số thì dùng placeholder; **không chấm điểm**;
  - code kiểm lại: `field` phải là dòng đã gửi (lùi về phần tử cha nếu chỉ số sai; trường cá nhân luôn bị bỏ); số không có trong CV ở câu ví dụ thành `[X%]`/`[X]`; câu ví dụ tự thêm bằng cấp hay loại nơi làm việc bị bỏ (giữ lời góp ý); tối đa 5;
  - danh sách mục chưa đạt gửi kèm chỉ gồm các mục **đang áp dụng**;
  - ra: `{requestId, score, ready, checks, suggestions[{field, section, message, example}], model, fallbackFrom}`.
- **Khác plan:**
  - Bỏ `aiStatus`. Điểm và `checks` không phụ thuộc API (giao diện tự tính bằng `reviewCv`), nên `/review` chỉ phục vụ phần góp ý của AI và dùng mã lỗi chuẩn (429 `RATE_LIMITED`, 502 `AI_OUTPUT_INVALID`…) như mọi endpoint AI. Không còn góp ý nào dùng được thì trả 502 và hoàn lượt. `score`/`checks` vẫn có trong response để phía server của vnejob dùng nếu cần.
  - Request là `{cv}` đầy đủ thay cho `CvCompact`: server cần đúng chỉ số phần tử để trả `field`; phần gửi cho model vẫn đã bỏ thông tin cá nhân.
  - Tên các mục đổi cho rõ: `sections.basics` → `sections.name` + `sections.contact`; `contact.email`/`contact.phone` → `contact.valid`; `length.summary` → `summary.length`; `length.bullets` → `bullets.length`; `bullets.placeholders` → `text.placeholders`; thêm `text.language` và `length.total`.

### 4.11 OpenAPI

Mỗi route khai báo schema request/response lấy từ package. `zod-openapi` dựng tài liệu và phục vụ tại `GET /api/cv-ai/openapi.json`. Script `npm run openapi:generate` ghi `docs/cv-assist/openapi.json` vào repo để bàn giao, mở được bằng Swagger Editor hoặc Postman. Mỗi phase thêm endpoint mới vào tài liệu.

### 4.12 Bảng Postgres (Drizzle; migration do drizzle-kit sinh ra trong `apps/api/drizzle/`)

| Bảng | Cột | Index / ràng buộc |
|---|---|---|
| `cv_ai_requests` | `id uuid pk`, `user_id text`, `feature text`, `provider text`, `model text`, `prompt_version text`, `input_tokens int null`, `output_tokens int null`, `latency_ms int null`, `status text`, `error_code text null`, `created_at timestamptz default now()` | `(user_id, created_at)`, `(feature, created_at)`. **Không có cột nội dung.** |
| `cv_ai_cache` | `key text pk`, `feature text`, `params jsonb`, `result jsonb`, `prompt_version text`, `hit_count int default 0`, `created_at timestamptz` | `(feature, created_at)` |
| `cv_ai_feedback` | `id uuid pk`, `request_id uuid fk → cv_ai_requests`, `user_id text`, `accepted boolean`, `item text null`, `created_at` | `(request_id)` |
| `cv_ai_usage_daily` *(thêm mới)* | `user_id text`, `day date`, `count int` | pk `(user_id, day)` |
| `cv_drafts` | `id uuid pk`, `user_id text`, `title text`, `language text`, `template text`, `data jsonb` (Cv), `created_at`, `updated_at` | `(user_id, updated_at)`. Chỉ dùng cho demo; có chứa nội dung CV. |

Bản MVP chưa dùng tới extension `vector`; Phase 6 sẽ cân nhắc.

---

## 5. Frontend (apps/web)

### 5.1 Màn hình và route

| Route | Màn hình |
|---|---|
| `/` | Chuyển hướng sang `/tao-cv`. |
| `/tao-cv` | Chọn cách tạo CV: hai thẻ "Up CV có sẵn" và "AI hỗ trợ tạo CV". |
| `/tao-cv/ai` | Chọn mẫu (4 thẻ có ảnh minh họa), Ngành nghề, Chuyên môn, Năm kinh nghiệm, rồi nút "Tiếp tục với AI". |
| `/tao-cv/soan/[draftId]` | Trình soạn: 10 tab, form bên trái, xem trước trực tiếp bên phải. Thanh trên cùng có Ngôn ngữ CV, "Up CV có sẵn", "Lưu bản nháp", "Xuất PDF". |
| *(không cần route riêng)* | "Xuất PDF" gọi `window.print()` ngay tại trình soạn; một vùng chỉ hiện khi in chứa bản A4 thật (Q6, đổi lúc làm Phase 0). |
| `/admin/ai` | Thống kê sử dụng AI (Phase 5): hỏi mật khẩu `ADMIN_PASSWORD`, số liệu lấy từ api ở phía server bằng `CV_ADMIN_KEY` (đổi từ `/admin/cv-ai` lúc làm Phase 5). |

- Danh mục Ngành nghề, Chuyên môn và Năm kinh nghiệm dùng dữ liệu tĩnh trong `apps/web/src/data/` (xem Q8).
- Có 4 mẫu CV. "Tiêu chuẩn ATS" là bố cục 1 cột chữ thuần. "Hiện đại" và "Sáng tạo" là bố cục 2 cột. Font Be Vietnam Pro qua `next/font` (có bộ chữ tiếng Việt).

### 5.2 BFF (route handler của Next.js)

- Route `app/api/[...path]/route.ts` (runtime nodejs) chuyển tiếp request sang `CV_AI_API_URL`. Route này:
  - chỉ cho đi qua các đường dẫn trong danh sách cho phép (`cv-ai/*`, `cv-drafts/*`);
  - gắn `x-api-key` và `x-user-id`;
  - chuyển nguyên body (stream, dùng `duplex: "half"`) cho multipart và text stream;
  - đặt `Cache-Control: no-transform` và `X-Accel-Buffering: no` để stream không bị gom lại;
  - kiểm tra `Content-Length` ≤ 5.5 MB ngay từ cửa.
- Env của web không có biến nào mang tiền tố `NEXT_PUBLIC_` chứa khóa.

### 5.3 Component AI dùng lại được (`apps/web/src/components/cv-ai/`)

Các component này chỉ phụ thuộc vào shadcn/ui, `@cv-assist/cv-schema` và một interface `CvAiClient` (transport đổi được). Nhờ vậy team vnejob chép sang và tự cắm cách gọi API của họ. Thư mục có README riêng.

| Component / hook | Chức năng |
|---|---|
| `cv-ai-client.ts` | Các hàm gọi API có kiểu, dùng schema của package. Đổi mã lỗi sang câu tiếng Việt. Đọc stream bằng `ReadableStream`, không cần `@ai-sdk/react`. |
| `useSuggestion` | Quản lý vòng đời một gợi ý: idle → loading → ready/error → applied. Hỗ trợ hủy request. |
| `SuggestionCard` | Hiện đề xuất bên dưới hoặc bên cạnh ô, với nút **Dùng** / **Bỏ**. Placeholder `[…]` được tô màu. |
| `useUndoableField` | Lưu giá trị cũ khi bấm Dùng. Toast "Đã áp dụng gợi ý · Hoàn tác" hiện 10 giây; nút Hoàn tác cạnh ô còn đến khi người dùng tự sửa ô. |
| `AiSuggestButton` | Nút "Gợi ý bằng AI" cạnh các ô mục tiêu nghề nghiệp, mô tả kinh nghiệm và mô tả dự án. |
| `SummaryStream` | Hiện chữ dần dần khi viết mục tiêu nghề nghiệp, có nút dừng và chọn giọng văn. |
| `BulletRewrite` | Hiện danh sách gạch đầu dòng đề xuất. Nếu `hasPlaceholders` thì nhắc "Có chỗ cần bạn tự điền số liệu". |
| `ImproveMenu` | Menu "Cải thiện" cho các ô văn bản dài: Sửa chính tả & ngữ pháp, Viết chuyên nghiệp hơn, Viết ngắn gọn hơn, Dịch sang tiếng Anh / Dịch sang tiếng Việt. |
| `SkillSuggestionChips` | Chip theo ba nhóm; bấm một chip là thêm kỹ năng đó (vẫn hoàn tác được). Có nút "Gợi ý khác". |
| `DraftSuggestionsStep` | Bước đầu sau "Tiếp tục với AI": chọn chức danh (radio), 1 trong 2–3 phương án mục tiêu, các chip kỹ năng, các chứng chỉ (checkbox). Hai nút "Áp dụng lựa chọn" và "Bỏ qua". |
| `ParseUpload` | Dòng xin đồng ý (placeholder, chờ pháp lý duyệt) phải được tick mới cho chọn file. Có trạng thái đang tải và đang phân tích. |
| `ParseReviewDialog` | So sánh dữ liệu hiện có với dữ liệu mới theo từng mục. Chọn "Ghi đè toàn bộ" hoặc "Gộp" (danh sách thì thêm mục mới, bỏ mục trùng; trường đơn thì chọn từng trường). Trường chưa chắc tô vàng kèm lý do và mặc định không được chọn. Hiện ngôn ngữ nhận diện được. |
| `CvReviewPanel` | Điểm, danh sách việc cần sửa, góp ý của AI. Bấm một việc gọi `onJump(field)`; trình soạn chuyển tab, cuộn tới và focus ô đó, kèm viền sáng 2 giây. **Thực tế (Phase 4):** ở khung bên phải trên màn rộng, trong tab Xem trước trên màn hẹp; trạng thái góp ý AI giữ ở `useAiReview` của trình soạn. |

**Quy tắc chung:** AI không bao giờ ghi trực tiếp vào state của CV. Mọi thay đổi chỉ đi qua nút Dùng (hoặc thêm chip), và luôn hoàn tác được. Bấm Dùng hoặc Bỏ đều gửi `/feedback`.

### 5.4 Thông báo tiếng Việt

| Trạng thái | Nội dung |
|---|---|
| Đang tải | "AI đang gợi ý…", "Đang phân tích CV của bạn (có thể mất tới 1 phút)…" |
| Lỗi | Lấy `message` theo §4.3, kèm nút "Thử lại". |
| Hết lượt | "Bạn đã dùng hết N lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00." Đồng thời khóa các nút AI. |
| Sắp hết lượt | Badge "Còn N lượt hôm nay", lấy từ header `x-cv-ai-quota-remaining`. |
| AI tắt | Ẩn các nút AI; trình soạn vẫn dùng bình thường. |

---

## 6. Biến môi trường

Dùng một file `.env` duy nhất ở gốc repo. `apps/api` nạp file bằng `process.loadEnvFile`, `apps/web` nạp bằng `loadEnvConfig` của `@next/env` trong `next.config.ts`, docker compose tự đọc. Mỗi biến trong `.env.example` có chú thích.

```dotenv
# --- docker compose ---
POSTGRES_PORT=5433                # cổng ra ngoài máy; đổi thì sửa luôn port trong DATABASE_URL
# --- apps/api ---
API_PORT=4000
DATABASE_URL=postgres://cv_assist:cv_assist@localhost:5433/cv_assist
DATABASE_URL_TEST=postgres://cv_assist:cv_assist@localhost:5433/cv_assist_test
CV_AI_SERVICE_API_KEY=            # khóa dịch vụ; client gửi qua header x-api-key
CV_AI_ENABLED=true                # feature flag cho toàn module /api/cv-ai
CV_AI_PROVIDER=google             # google | openai | anthropic
CV_AI_MODEL=gemini-3.5-flash-lite # bóc tách và viết nội dung (xem "Đo model", Phase 1)
CV_AI_MODEL_FAST=gemini-3.5-flash-lite   # gợi ý kỹ năng, sửa chính tả
GOOGLE_GENERATIVE_AI_API_KEY=     # key của Google Cloud project có bật thanh toán (Q2)
                                  # nhớ đặt ngân sách và cảnh báo chi phí trong Google Cloud Billing
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
CV_AI_DAILY_LIMIT_PER_USER=30
CV_AI_CACHE_TTL_DAYS=30
CV_AI_PARSE_MAX_PAGES=5
CV_AI_LOG_RETENTION_DAYS=90       # Phase 5: giữ cv_ai_requests, cv_ai_feedback (npm run db:prune)
CV_DRAFT_RETENTION_DAYS=30        # Phase 5: giữ cv_drafts của bản demo
CV_AI_FREE_TIER=false             # true khi dùng key miễn phí: cảnh báo "không tải CV thật"
CV_ADMIN_KEY=                     # Phase 5: khóa cho /admin/* (x-admin-key), khác khóa dịch vụ; api và web
# --- apps/web ---
WEB_PORT=3001
CV_AI_API_URL=http://localhost:4000
ADMIN_PASSWORD=                   # Phase 5, mật khẩu trang /admin/ai
```

---

## 7. Danh sách file sẽ tạo

```
cv-assist/
├─ package.json            # workspaces + các script tổng (bảng bên dưới)
├─ package-lock.json  .nvmrc  .gitignore  .editorconfig  .prettierrc  .env.example
├─ tsconfig.base.json  eslint.config.js  README.md
├─ docker-compose.yml       # db: pgvector/pgvector:pg18, cổng 5433, healthcheck, volume
├─ docker/postgres/init.sql # tạo database cv_assist_test
├─ docs/cv-assist/
│  ├─ SPEC.md  PLAN.md
│  ├─ INTEGRATION.md        # tạo ở Phase 1, cập nhật mỗi phase
│  ├─ openapi.json          # sinh tự động
│  └─ GO-LIVE.md            # Phase 5: checklist trước khi chạy thật
├─ fixtures/cv-samples/     # Phase 3
│  ├─ README.md             # bảng: mẫu nào tái hiện lỗi nào
│  ├─ src/*.html            # nguồn để sinh PDF/PNG/DOCX
│  └─ <tên-mẫu>.{pdf,docx,txt,png} + <tên-mẫu>.expected.json
├─ scripts/build-fixtures.ts   # Chrome headless (PDF, PNG) + textutil (DOCX)
├─ packages/cv-schema/
│  ├─ package.json  tsconfig.json  vitest.config.ts
│  └─ src/
│     ├─ index.ts  cv.ts  enums.ts  limits.ts  labels.ts  field-path.ts  compact.ts  factory.ts (createEmptyCv, newId)
│     ├─ text/  clean.ts  unwrap.ts  phone.ts  date.ts  language.ts
│     ├─ api/   common.ts (lỗi, header)  draft.ts  skills.ts  summary.ts  rewrite-bullets.ts
│     │         improve-text.ts  review.ts  parse.ts  feedback.ts  drafts.ts
│     └─ **/*.test.ts
├─ apps/api/
│  ├─ package.json  tsconfig.json  vitest.config.ts  drizzle.config.ts
│  ├─ drizzle/                      # migration do drizzle-kit sinh
│  └─ src/
│     ├─ server.ts  app.ts
│     ├─ config/   env.ts  model-prices.ts (Phase 5)
│     ├─ db/       client.ts  schema.ts
│     ├─ middleware/  request-id.ts  auth.ts  ai-enabled.ts  validate.ts  error-handler.ts
│     ├─ lib/      logger.ts  errors.ts  hash.ts  time.ts
│     ├─ ai/       providers.ts  run.ts
│     ├─ services/ rate-limit.ts  cache.ts  request-log.ts  stats.ts  prune.ts (Phase 5)
│     ├─ prompts/  version.ts  CHANGELOG.md  prompts.lock.json  shared/{rules,style-vi,data-block}.ts
│     │            skills|improve-text|draft|summary|rewrite-bullets|parse|review.prompt.ts
│     ├─ features/ skills/  improve-text/  draft/  summary/  rewrite-bullets/  feedback/  drafts/
│     │            parse/  (route, file-type, extract, postprocess, cross-check)
│     │            review/ (route, scoring, action-verbs)
│     │            admin.ts (Phase 5: GET /admin/cv-ai/stats)
│     ├─ openapi/document.ts
│     └─ scripts/  check-provider.ts  generate-openapi.ts  eval-cv-ai.ts  prune-db.ts (Phase 5)
│  └─ test/        helpers (mock model, test db, app factory) + *.test.ts
└─ apps/web/
   ├─ package.json  next.config.ts  tsconfig.json  components.json  postcss.config.mjs
   └─ src/
      ├─ app/  layout.tsx  globals.css (theme xanh lá)  page.tsx
      │        tao-cv/page.tsx  tao-cv/ai/page.tsx  tao-cv/soan/[draftId]/page.tsx  tao-cv/soan/[draftId]/in/page.tsx
      │        api/[...path]/route.ts (BFF)  admin/ai/{page.tsx, dang-nhap, dang-xuat} (Phase 5)
      ├─ components/ui/        # sinh bằng shadcn
      ├─ components/editor/    # tab, form từng mục, CvPreview, 4 template
      ├─ components/cv-ai/     # component AI dùng lại được, kèm README
      ├─ lib/                  # bff.ts, editor-store.ts, field-focus.ts
      └─ data/                 # industries.ts, years.ts, sample-cv.ts
```

**Script ở gốc repo:**

| Script | Việc làm |
|---|---|
| `dev` | Chạy song song: `tsc -w` cho package schema, api (`tsx watch`), web (`next dev -p 3001`). |
| `db:up` / `db:down` | `docker compose up -d` / `docker compose down`. |
| `db:generate` / `db:migrate` | Gọi drizzle-kit. |
| `lint` / `typecheck` / `test` / `test:integration` / `build` | Chạy trên mọi workspace. `test:integration` cần DB đang chạy. |
| `check` | Gộp lint + typecheck + test + test:integration + build. Đây là cổng kiểm tra cuối mỗi phase. |
| `openapi:generate` / `cv-ai:check` / `fixtures:build` / `eval:cv-ai` | Sinh tài liệu OpenAPI / thử kết nối provider / sinh lại fixtures / chạy eval. |

---

## 8. Thư viện phụ thuộc

- **Trong danh sách đã chốt:** `ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`, `zod`, `mammoth`, `express`, `next`, `react`, `tailwindcss`, shadcn/ui, `drizzle-orm`, `drizzle-kit`, `vitest`.
- **Thư viện nhỏ, cần để chạy stack đã chốt.** Tôi sẽ cài, trừ khi anh/chị phản đối:
  - `pg` (driver cho Drizzle);
  - `multer` (nhận multipart);
  - `zod-openapi`;
  - `tsx` (chạy api lúc dev);
  - `concurrently` (script `dev`);
  - `typescript-eslint`, `@eslint/js`, `eslint-config-next`, `prettier`;
  - các gói `@types/*`;
  - những gói shadcn kéo theo: `radix-ui`, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `sonner`, `tw-animate-css`.
- **Cần anh/chị duyệt:** `unpdf` 2.2.3 (3.1 MB, MIT; là bản pdf.js đóng gói cho server). Gói này dùng để lấy lớp chữ PDF phục vụ kiểm tra chéo và đếm trang. Phương án thay thế là `pdfjs-dist`, nặng 37.6 MB (xem Q1).
- **Cố ý không dùng:**
  - `file-type`: tự viết phần kiểm tra magic bytes;
  - `pino`: tự viết logger theo danh sách trường cho phép, chắc chắn không lộ dữ liệu;
  - `supertest`: test bằng `app.listen(0)` cùng `fetch` có sẵn trong Node;
  - Puppeteer và `@react-pdf/renderer`: PDF xuất qua chức năng in của trình duyệt;
  - `@ai-sdk/react`;
  - Redis.

---

## 9. Các phase

Cổng kiểm tra cuối mỗi phase: `npm run db:up && npm run check` phải qua toàn bộ. Sau đó tôi đánh dấu xong trong file này, tóm tắt thay đổi, ghi cách tự kiểm tra, đề xuất commit message, rồi dừng chờ anh/chị. Tôi chỉ commit khi anh/chị nói "commit", và không push.

### Phase 0: khung monorepo, docker compose, UI tĩnh

- [x] Root: workspaces, `tsconfig.base.json`, ESLint flat config, Prettier, `.nvmrc`, `.gitignore`, `.env.example`, các script ở §7.
- [x] `docker-compose.yml`: dịch vụ `db` (pg18 + pgvector, cổng 5433, healthcheck), file `init.sql` tạo database test.
- [x] `packages/cv-schema`: `CvSchema` cùng các schema con, enum, giới hạn, `SECTION_LABELS` vi/en, `createEmptyCv`, CV mẫu. Test: schema nhận CV mẫu, từ chối dữ liệu vượt giới hạn, có đủ nhãn cho mọi mục ở cả hai ngôn ngữ.
- [x] `apps/api`: Express app, `GET /health` (gồm `SELECT 1` tới DB), middleware auth và xử lý lỗi, nạp env bằng Zod, Drizzle client và `drizzle.config.ts` (chưa có bảng). Test: auth (thiếu hoặc sai khóa, `x-user-id` sai định dạng) và `/health`.
- [x] `apps/web`: Next.js, Tailwind 4, shadcn/ui, theme xanh lá, font tiếng Việt. Ba màn `/tao-cv`, `/tao-cv/ai`, `/tao-cv/soan/demo` chạy trên state cục bộ với CV mẫu tĩnh. Đủ 10 tab với nhãn viết hoa đồng nhất. Xem trước trực tiếp với 4 mẫu. Tiêu đề mục lấy từ `SECTION_LABELS` theo `cv.language` (công tắc chuyển vi/en để tới Phase 4). "Xuất PDF" dùng chức năng in. Hai nút "Lưu bản nháp" và "Up CV có sẵn" hiện ở trạng thái tạm tắt, ghi "Sắp có".
- **Tự kiểm tra:** chạy `npm i`, `cp .env.example .env`, `npm run db:up`, `npm run dev`. Mở `http://localhost:3001/tao-cv` và đi hết ba màn. Gọi `curl localhost:4000/health` khi có và khi không có `x-api-key`.
- **Những điểm thực tế khác so với kế hoạch:**
  - **ESLint 9.39.5, chưa phải 10:** `eslint-config-next` kéo theo `eslint-plugin-react`, `import` và `jsx-a11y`; ba plugin này còn khai báo peer là ESLint ≤ 9, npm báo xung đột khi cài bản 10. Không dùng `--legacy-peer-deps` để ép. npm cảnh báo ESLint 9 đã hết hỗ trợ; xem rủi ro ở §10.
  - **shadcn (preset Nova, nền Radix):**
    - dùng gói `cn` (repo `shadcn-ui/cn`) thay cho cặp `clsx` + `tailwind-merge`;
    - gói `shadcn` nằm trong dependencies vì `globals.css` import `shadcn/tailwind.css`;
    - có thêm `next-themes`, do component Toaster cần.
  - **Xuất PDF:** in ngay tại trình soạn. Một vùng chỉ hiện khi in chứa bản A4 thật, nên không cần route `/in` riêng như đã ghi ở §5.1.
  - **Phần bổ sung:**
    - `GET /api/cv-ai/status` trả `{ aiEnabled }` để bên gọi biết có nên hiện nút AI;
    - tham số `?mau=vi|en` ở trình soạn mở sẵn CV mẫu (tiện chia sẻ link demo);
    - `normalizePhoneVN` và `formatPhone` làm sớm, vì bản xem trước cần định dạng SĐT theo ngôn ngữ.
  - `/health` cũng yêu cầu `x-api-key`, đúng như mục 10.4 của SPEC ("mọi request").
  - **Cổng Postgres:** trên máy này, cổng 5433 đang bị một PostgreSQL cài sẵn chiếm, nên file `.env` trên máy dùng 5434. `.env.example` vẫn để mặc định 5433, kèm hướng dẫn đổi cổng.
  - `next dev` (Next 16) tự sinh file `apps/web/AGENTS.md`, nhắc đọc docs đi kèm trong `node_modules/next/dist/docs/`. File được giữ lại trong repo.
  - **Hạn chế đã biết:**
    - Ở hai mẫu 2 cột, khi CV dài hơn 1 trang, nền màu của cột phụ không kéo hết trang 2.
    - Chrome headless không mô phỏng được màn hình rộng dưới 500px, nên giao diện ở 390px cần kiểm tra tay bằng chế độ thiết bị (device mode) của DevTools.

### Phase 1: nền tảng backend

- [x] Các bảng `cv_ai_requests`, `cv_ai_cache`, `cv_ai_feedback`, `cv_ai_usage_daily`, `cv_drafts`, cùng migration `drizzle/0000_init.sql`.
- [x] Lớp AI: `ai/providers.ts`, `ai/gateway.ts`, `ai/retry.ts`, `ai/thinking.ts`, `ai/errors.ts`. Logger theo danh sách trường cho phép, mã lỗi `AI_BUSY`, chặn khi AI tắt.
- [x] Dịch vụ: `services/quota.ts`, `services/cache-key.ts`, `services/pg-stores.ts`, và `features/ai-request.ts` (mỗi request đúng một dòng log).
- [x] `prompts/`: `version.ts`, `shared/*`, `skills.prompt.ts`, `improve-text.prompt.ts`, `prompts.lock.json`, `CHANGELOG.md`.
- [x] Endpoint `/skills` (có cache), `/improve-text` (4 action), `/feedback`, và CRUD `/api/cv-drafts`.
- [x] OpenAPI (`GET /api/cv-ai/openapi.json` và `docs/cv-assist/openapi.json`). Các script: `openapi:generate`, `prompts:lock`, `cv-ai:check`, `smoke:cv-ai`.
- [x] Favicon cho `apps/web`: `favicon.ico`, `icon.svg`, `apple-icon.png`.
- [x] Cập nhật `INTEGRATION.md`: endpoint, header, hạn mức, mã lỗi.
- **Chuyển sang Phase 2** (Phase 1 chỉ làm backend):
  - BFF `app/api/[...path]` và cookie người dùng demo;
  - bật "Lưu bản nháp" và mở lại bản nháp;
  - **UI menu "Cải thiện"** (sửa lỗi, chuyên nghiệp hơn, ngắn gọn hơn, dịch) cùng các UI gợi ý khác.
- **Test:**
  - tạo cache key (khóa ổn định, chuẩn hóa ngành, chia nhóm năm, lọc kỹ năng đã có);
  - rate limit: unit test với store giả, và test tích hợp trên Postgres thật gồm 20 request đồng thời không vượt hạn mức, mốc ngày theo giờ Việt Nam, hoàn lượt khi provider lỗi;
  - `/skills` và `/improve-text` với `MockLanguageModelV4`: đúng schema, giới hạn input, 429, 503 khi tắt cờ, timeout ra 504;
  - log không chứa nội dung input;
  - test khóa prompt.
- **Tự kiểm tra:** dùng `curl` gọi `/api/cv-ai/skills` hai lần; lần thứ hai trả `cached: true` và không trừ lượt. Đặt `CV_AI_DAILY_LIMIT_PER_USER=2` để thấy 429. Chạy `npm run cv-ai:check` và `npm run smoke:cv-ai` (cần key thật; chỉ dùng dữ liệu giả).
- **Những điểm thực tế khác so với kế hoạch:**
  - **Retry:** tự viết thay cho `maxRetries` của AI SDK. Lý do: AI SDK không đọc thời gian chờ provider đề xuất, và tự viết thì test được mà không phải chờ thật.
  - **`/feedback` nhận thêm trường `item`.** API kiểm tra `requestId` có thuộc đúng `x-user-id` không; nếu không thì trả 404.
  - **`/api/cv-drafts` giới hạn body 1 MB** (vì có ảnh đại diện dạng data URL) và tối đa 20 bản nháp mỗi người dùng.
  - **Server không khởi động khi `CV_AI_ENABLED=true` mà thiếu key.** Lúc chưa có key, đặt `CV_AI_ENABLED=false` để chạy api; khi đó các endpoint AI trả 503 `AI_DISABLED`.
- **Bổ sung trước khi commit (2026-12-03), sau smoke test đầu tiên với Gemini thật:**
  - **Tự chuyển model** (`ai/fallback.ts`, nằm trong gateway nên mọi endpoint, kể cả Phase 2, đều dùng):
    - khi model main vẫn quá tải (503/429/529) sau các lần thử lại, hoặc hết thời gian chờ, gateway gọi lại MỘT lần bằng model fast, không retry;
    - `cv_ai_requests` ghi model thực sự đã dùng và cột mới `fallback_from` (migration `0001`);
    - response trả `model` và `fallbackFrom`, kèm header `x-cv-ai-model` và `x-cv-ai-model-fallback-from`;
    - vẫn chỉ trừ một lượt; nếu cả hai model đều lỗi thì hoàn lượt;
    - lỗi 400 hay output sai schema thì không chuyển.
  - **Thời gian chờ theo loại tác vụ** (`ai/timeouts.ts`) đặt theo số đo bên dưới.
  - **Prompt `/skills`** (`PROMPT_VERSION` 2026-12-03.1): dùng đúng tên công cụ và hệ thống mà tin tuyển dụng ở Việt Nam ghi (HTKK, eTax, MISA…), không thêm từ chỉ cấp độ. Code lọc gợi ý gần trùng với kỹ năng đã có (`skillCore`: "Excel nâng cao" ≈ "Excel"), nhưng giữ kỹ năng chuyên sâu hơn như "Excel VBA".
  - **Prompt `/improve-text`:** đầu vào là đoạn văn thì trả về đoạn văn, không đổi thành gạch đầu dòng.
  - **Script mới `cv-ai:probe`** đo nhiều model, mỗi model một lần, không retry. `cv-ai:check` có thêm `--tier`.

#### Đo model (2026-12-03, key Gemini miễn phí, dữ liệu giả)

3 vòng cách nhau khoảng 1 phút. Mỗi vòng gồm `cv-ai:check --tier=main` (retry như chạy thật) và một lần gọi cho mỗi model với prompt `professional` (không retry, timeout 90 giây). Vòng 2 bị loại: cả 5 model đều lỗi trong 1–16 ms mà không có HTTP status, tức request chưa tới Google (lỗi mạng tại máy).

| Model | Thinking | Vòng 1 | Vòng 3 | Thành công |
|---|---|---|---|---|
| gemini-3.8-flash | low | không trả lời trong 90 giây | 503 sau 5,8 giây | 0/2 |
| gemini-3.7-flash | low | 503 sau 2,5 giây | 503 sau 7,8 giây | 0/2 |
| gemini-3.6-flash | minimal | 503 sau 40,2 giây | 503 sau 6,7 giây | 0/2 |
| gemini-3.5-flash | minimal | 503 sau 1,2 giây | 503 sau 1,1 giây | 0/2 |
| gemini-3.5-flash-lite | minimal | OK 0,76 giây | OK 0,82 giây | 2/2 |

- **`cv-ai:check --tier=main` (gemini-3.8-flash):** vòng 1 hết 30 giây chờ; vòng 3 bị 503 cả 3 lần (tổng 29,5 giây).
- **Smoke của anh/chị trước đó:** hai request `professional` và `translate` dừng ở đúng 45 giây, tức chạm timeout cũ của model main.
- **Kết luận:**
  - lỗi nằm ở phía capacity của gói miễn phí cho các model Flash lớn: model bị treo hoặc trả 503, không phải do timeout của ta ngắn hay do mức thinking (đã thử chờ tới 90 giây);
  - `gemini-3.5-flash-lite` là model duy nhất ổn định: 0,7–1,5 giây trên mọi tác vụ đã đo.
- **Smoke sau khi sửa** (`.env` vẫn để main = gemini-3.8-flash): 6/6 bước thành công.
  - `professional` và `translate` tự chuyển sang gemini-3.5-flash-lite, mỗi bước khoảng 21 giây (20 giây chờ model main rồi chuyển);
  - các bước khác dưới 1,4 giây;
  - 6 request ghi đúng 6 dòng log.
- **Hai điểm còn mở ở đây đã xử lý ở Phase 2 (mục A):**
  - khi dịch, placeholder được dịch theo, ví dụ `[số năm]` → `[number of years]`;
  - `/skills` không gợi ý lại tên ngành hay chuyên môn (code lọc, không phân biệt hoa thường và dấu).

### Phase 2: AI hỗ trợ tạo CV

- [x] Trường `languages[]` cho mục Ngoại ngữ (đã duyệt), khối "Ngoại ngữ" trong tab Kỹ năng, mục "NGOẠI NGỮ / LANGUAGES" trong bản xem trước và PDF.
- [x] Phần chuyển từ Phase 1: BFF `app/api/[...path]` (gắn `x-api-key` và `x-user-id`, chuyển tiếp stream), cookie người dùng demo, bật "Lưu bản nháp" và mở lại bản nháp qua `/tao-cv/soan/[draftId]`, cảnh báo khi rời trang mà còn thay đổi chưa lưu.
- [x] UI menu "Cải thiện" (sửa lỗi, chuyên nghiệp hơn, ngắn gọn hơn, dịch) gọi `/improve-text` cho mục tiêu nghề nghiệp, mô tả kinh nghiệm, mô tả dự án và mô tả hoạt động.
- [x] Sửa thanh công cụ bị tràn ở khoảng 1000px; đổi dãy tab thành một hàng cuộn ngang.
- [x] Prompt và endpoint `/draft`, `/summary` (stream), `/rewrite-bullets` (không bịa số; code thay số mới bằng `[X%]` / `[X]`).
- [x] Component AI: gợi ý mục tiêu nghề nghiệp (stream), gạch đầu dòng cho kinh nghiệm và dự án, menu Cải thiện, chip kỹ năng.
- [x] Luồng "Tiếp tục với AI": tạo bản nháp, mở trình soạn, hiện bước gợi ý của `/draft`.
- [x] Dùng / Bỏ / Hoàn tác và gửi feedback; thông báo tiếng Việt cho mọi trạng thái.
- [x] Phần A từ smoke Phase 1: dịch cả placeholder; `/skills` lọc tên ngành và chuyên môn bằng code. `PROMPT_VERSION` 2026-12-03.2.
- **Test:**
  - các endpoint với mock model; riêng `/summary` mock stream nhiều đoạn chữ, gồm các ca chuyển model trước chunk đầu, lỗi giữa chừng, người dùng hủy;
  - `/rewrite-bullets`: model giả cố tình bịa "30%" thì kết quả có `[X%]`, `hasPlaceholders = true`; số có trong input được giữ;
  - `hasPlaceholders` được tính bằng code (regex), không tin vào giá trị model tự báo;
  - prompt của `/summary` không chứa họ tên, email hay SĐT (kiểm tra `toCompactCv`);
  - schema: `languages[]`, nâng cấp dữ liệu cũ (`upgradeLegacyCv`), nhãn trình độ vi/en.
- **Tự kiểm tra:** xem phần "Cách tự kiểm tra trên trình duyệt" trong báo cáo Phase 2 và `README.md` (chạy với `CV_AI_PROVIDER=mock` để không tốn lượt của key miễn phí).
- **Những điểm thực tế khác so với kế hoạch:**
  - **`/summary` trả NDJSON, không phải text thuần** (lệch so với SPEC "ra: text"). Mỗi dòng là một sự kiện `start` / `delta` / `done` / `error`. Lý do: text thuần không báo được lỗi giữa chừng, nên giao diện không phân biệt được "AI viết xong" với "AI bị cắt". Nếu lỗi giữa chừng, client nhận `error` với mã `AI_INTERRUPTED` (câu tiếng Việt kèm nút Thử lại) và bỏ phần chữ đã nhận, không ghép nửa cũ với nửa mới.
  - **Chuyển model với stream** chỉ xảy ra trước chunk đầu tiên (thời gian chờ chunk đầu: 15 giây với model main, 12 giây với model fast; tổng tối đa 45 giây). Khi người dùng bấm Dừng thì không chuyển model. Lượt: lỗi giữa chừng do provider thì hoàn lượt; người dùng tự bấm Dừng sau khi chữ đã hiện thì vẫn tính (model đã chạy), dòng log ghi `CANCELLED`.
  - **Chặn số bịa bằng code** (`services/number-guard.ts`) cho cả `/rewrite-bullets` và `/draft`: số nào không có trong input (kể cả "%") bị thay bằng `[X%]` hoặc `[X]`; số ở dạng `[…]` thì bỏ qua. Log ghi số lần thay (`replacedNumbers`), không ghi nội dung.
  - **Provider giả `CV_AI_PROVIDER=mock`** cho phát triển giao diện và E2E mà không tốn lượt (server từ chối chạy với `NODE_ENV=production`). Model giả cố tình bịa "30%" ở bước gạch đầu dòng để thấy lớp chặn số hoạt động.
  - **Tên component thực tế:** `useProposal` (thay `useSuggestion` + `useUndoableField`), `SuggestionPanel` (thay `SuggestionCard`), `AiTextareaField` (gồm `ImproveMenu`, nút "Gợi ý bằng AI" và stream mục tiêu nghề nghiệp), `AiBulletsAssist`, `SkillSuggestions`, `DraftSuggestions`. Chưa làm README riêng cho thư mục `cv-ai/`; để Phase 5 cùng phần hướng dẫn chép component.
  - **Hoàn tác:** toast "Đã dùng gợi ý của AI · Hoàn tác" và thanh Hoàn tác cạnh ô. Nếu người dùng đã sửa ô sau khi bấm Dùng thì không hoàn tác (để không xóa phần tự sửa), có thông báo giải thích.
  - **BFF:** chỉ cho qua `cv-ai/*` và `cv-drafts/*`; giới hạn body 6 MB theo `Content-Length` (đủ cho file 5 MB của Phase 3; api còn giới hạn riêng từng endpoint); stream NDJSON có `no-transform` và `X-Accel-Buffering: no`. Cookie `cv_demo_uid` là httpOnly, `SameSite=Lax`.
  - **"Tiếp tục với AI"** tạo bản nháp thật trước (có ngành, chuyên môn, số năm) rồi mở `/tao-cv/soan/[id]?goi-y=1`. Áp dụng hoặc bỏ qua xong thì bỏ `?goi-y=1` khỏi URL, nên tải lại trang không gọi `/draft` lần nữa.
  - **Kiểm tra trình duyệt (2026-12-03, provider giả):** đi trọn luồng ở 1280px, 1000px và 390px, 0 lỗi console. Sửa thêm: ở 390px nhãn ô dài bị ép xuống nhiều dòng vì nút AI; nay nút AI và bộ đếm xuống dòng dưới nhãn.
- **Smoke thật cuối phase (2026-12-03, gemini-3.5-flash-lite cho cả main và fast, dữ liệu giả):** `--only=translate,skills,draft,summary,rewrite`, 5 lượt gọi model + 1 lần trúng cache.
  - 6/6 request thành công, không request nào phải chuyển model; 0,6–3,1 giây mỗi request (summary stream 0,7 giây, 5 đoạn chữ).
  - `translate` dịch cả placeholder: `[số năm]` → `[number of years]`, `[số người]` → `[number of people]`.
  - `skills` không còn gợi ý lại "Kế toán tổng hợp"; tên công cụ đúng kiểu tin tuyển dụng Việt Nam (MISA, HTKK, eTax).
  - `rewrite` (input có số 3 và 50): 4 gạch đầu dòng, không có con số nào ngoài input; câu "doanh số tăng khá nhiều" được giữ ý mà không bịa phần trăm.
  - **Phát hiện ở `draft`:** model viết "[2] năm kinh nghiệm" (đóng ngoặc chính số năm người dùng đã cho), giao diện sẽ tô vàng như chỗ cần tự điền. Sửa bằng code trong lớp chặn số: ngoặc chỉ chứa một con số có trong input thì bỏ ngoặc; số mới trong ngoặc thì thành `[X]` / `[X%]`. Prompt không đổi (không tăng `PROMPT_VERSION`, không tốn thêm lượt gọi); có test lặp lại đúng kết quả này.

### Phase 2.1: sửa chất lượng nội dung AI và vài điểm giao diện (trước Phase 3)

- [x] Đưa script E2E vào repo: `e2e/editor-flow.mjs`, `npm run e2e`, hướng dẫn trong README.
- [x] `/draft` và `/summary` không tự thêm bằng cấp, trường học, chức danh hay tên công ty; dùng danh từ trung tính ("Nhân sự Marketing", "Chuyên viên…").
  - Prompt: quy tắc `NEUTRAL_PERSON_RULE` dùng chung.
  - Code (`services/credential-guard.ts`): chỉ kiểm bằng cấp và trường học, vì đây là những từ rõ nghĩa (Cử nhân, Kỹ sư, Thạc sĩ, Tiến sĩ, Cao đẳng, Đại học, Học viện, tốt nghiệp, Bachelor, Master's, MBA, PhD, University…), so theo khái niệm vi/en với input.
    - `/draft`: bỏ phương án vi phạm; nếu không còn phương án nào thì trả 502 `AI_OUTPUT_INVALID` và hoàn lượt.
    - `/summary`: stream xong mới kiểm; nếu vi phạm thì gửi sự kiện lỗi `AI_OUTPUT_INVALID` thay cho `done` và hoàn lượt; giao diện bỏ kết quả và cho Thử lại.
    - Không kiểm chức danh và tên công ty bằng code, vì dễ báo nhầm (ví dụ "phát triển lên vị trí trưởng nhóm" là mong muốn hợp lệ).
    - Cố ý không dùng "BSc/MSc" (trùng "BSC" – Balanced Scorecard) và "engineer" (chức danh phổ biến). "Học viện" khác "học viên" nhờ so đúng dấu.
- [x] `/rewrite-bullets`:
  - giữ đúng ai làm việc gì (prompt, ví dụ khác câu của smoke để kiểm được model có hiểu quy tắc);
  - giữ từ ước lượng: prompt, kèm code thêm lại "khoảng"/"gần"/"tầm"/"~"… nếu mọi lần con số đó xuất hiện trong input đều là ước lượng. Không dùng "hơn"/"trên"/"over" vì dễ nhầm ("nhanh hơn 30%", "trên 3 nền tảng");
  - kết quả chung chung thì thêm placeholder (prompt); `hasPlaceholders` vẫn tính bằng code.
- [x] Chứng chỉ chỉ dùng tên hiện hành (prompt). Code bỏ thêm vài tên chắc chắn đã đổi hoặc ngừng cấp: GAIQ, Facebook Blueprint, MCSA/MCSE/MCSD, ITIL v3, CCNA Routing and Switching.
- [x] Tên kỹ năng bỏ tiền tố/hậu tố thừa ("Kỹ năng…", "Khả năng…", "Năng lực…", "…skills") bằng prompt và code; tên riêng kiểu "eTax" giữ nguyên chữ thường đầu.
- [x] Chứng chỉ ngoại ngữ chọn từ `/draft` (IELTS, TOEIC, TOEFL, VSTEP, Cambridge, JLPT, HSK, TOPIK, DELF, Goethe…) vào mục Ngoại ngữ (trường `certificate`), không vào mục Chứng chỉ.
  - Hàm thuần `applyDraftSelection` và `languageOfCertificate` trong `@cv-assist/cv-schema` (vnejob dùng lại được), có test.
  - Bước gợi ý ghi "→ mục Ngoại ngữ" cạnh các chứng chỉ này.
- [x] 390px:
  - dòng "Còn N/30 lượt AI hôm nay" không bị ẩn theo màn hình; nó chỉ hiện sau lần gọi AI đầu tiên vì số lượt lấy từ header. Nay `/status` trả luôn `quota` (body và header), nên dòng này hiện ngay khi mở trình soạn trên mọi màn hình;
  - dãy tab có lớp mờ dần và mũi tên › ở mép phải khi còn tab bị khuất; cuộn hết thì lớp mờ chuyển sang mép trái.
- [x] `PROMPT_VERSION` 2026-12-03.3.
- **Test:** model giả lặp lại đúng các lỗi của smoke thật:
  - "Cử nhân Marketing", "[2] năm", "Google Analytics Individual Qualification", "Kỹ năng giải quyết vấn đề", mất chữ "khoảng";
  - lớp chặn bằng cấp với các ca dễ báo nhầm;
  - ánh xạ chứng chỉ ngoại ngữ;
  - `/status` có số lượt.
- **E2E** (`npm run e2e`, provider giả): đạt toàn bộ kiểm tra ở 1280px, 1000px và 390px, 0 lỗi console.
- **Smoke thật** (2026-12-03, `--only=draft,rewrite`, gemini-3.5-flash-lite, dữ liệu giả, 2 lượt gọi): 2/2 thành công, không phải chuyển model. Code không phải sửa hay lọc mục nào (prompt mới tự làm đúng).
  - `draft`: không còn "Cử nhân", số năm viết "2 năm", không còn tiền tố "Kỹ năng", không có tên chứng chỉ cũ (Google Analytics Certification, Google Ads Search Certification, Inbound Marketing – HubSpot Academy).
  - `rewrite`: giữ "khoảng 50 triệu"; "Viết nội dung fanpage và phối hợp với team thiết kế làm banner" (đúng ai làm gì); "doanh số tăng [X%]" (`hasPlaceholders = true`).
  - **Còn thấy:** một phương án mục tiêu viết "làm việc tại các agency và doanh nghiệp…" (tự thêm loại nơi làm việc). Chưa sửa; đề xuất bổ sung vào `NEUTRAL_PERSON_RULE` ở lần đổi prompt sau, kèm một lần smoke.

### Phase 3: Up CV có sẵn bằng LLM (lỗi a, b, c)

- [x] Hàm làm sạch và chuẩn hóa trong package (`text/clean.ts`, `text/date.ts`, `text/language.ts`, `phone.ts`): `cleanText`, `unwrapLines`, `splitBullets`, `toNameCase`, `normalizePhoneVN`, `parseDateText` / `parseDateRangeText` / `parseBirthDate`, `detectLanguage`.
- [x] `POST /api/cv-ai/parse` theo §4.9 (`apps/api/src/features/parse/`):
  - `file-type.ts`: magic bytes; `.doc`, RTF, ODT, HEIC/WebP… trả 415 kèm câu gợi ý "lưu lại thành DOCX hoặc PDF";
  - `extract.ts`: unpdf / mammoth / TXT (UTF-8, UTF-16 có BOM);
  - prompt `parse.prompt.ts` (dữ liệu trong `<user_data>`, không làm theo lệnh trong CV);
  - `postprocess.ts`: làm sạch, kiểm tra chéo với lớp chữ, `uncertainFields`.
  - File chỉ nằm trong bộ nhớ và bị ghi đè bằng 0 ngay khi xong (kể cả khi lỗi). Log chỉ có loại file, dung lượng, số trang và các con số đếm.
  - Một lần bóc tách là một lượt AI. Lỗi file không tốn lượt; provider lỗi thì hoàn lượt.
- [x] `uncertainFields[].applied`:
  - `false`: giá trị bị giữ lại, **không có trong `cv`**; người dùng phải tick "Vẫn dùng". Áp dụng cho địa chỉ nghi nhầm (lỗi a), email/SĐT không khớp file, họ tên không có trong file, và mọi thông tin liên hệ của ảnh chụp;
  - `true`: giá trị đã nằm trong `cv`, chỉ tô vàng để kiểm tra (tên công ty không có trong file, các trường model tự báo chưa chắc).
- [x] Fixtures: 8 mẫu giả trong `fixtures/cv-samples/`, mỗi mẫu có `.expected.json`. Sinh lại bằng `npm run fixtures:build` (xem README của thư mục). **Khác plan:**
  - không có mẫu `vi-chen-lenh`: câu chèn lệnh nằm trong mẫu DOCX `vi-1cot-nhan-su`, để không tốn thêm một lượt eval;
  - thêm `en-anh-chup.jpg` để có đủ cả PNG lẫn JPG;
  - DOCX sinh bằng script tự viết (`src/vi-1cot-nhan-su.docx.mjs` + `zip`), không dùng `textutil`, vì `textutil` không giữ được bảng.
- [x] Lỗi a, b, c: viết test trước (`parse-bugs.test.ts`, chạy đỏ với postprocess cũ), sau đó sửa.
  - **a:** địa chỉ chứa `@`, tên miền, trùng email/SĐT/họ tên, hoặc không có trong lớp chữ (so mờ, bỏ dấu) thì bị giữ lại, kèm lý do "Địa chỉ có thể bị nhận nhầm…".
  - **b:** mọi trường bỏ ký tự Private Use, "▯", "□", U+FFFD.
  - **c:** nối dòng bị ngắt giữa câu, nối từ tiếng Anh bị ngắt bằng gạch nối.
- [x] Web (**tên thực tế:** `ParseCvDialog` gồm cả bước tải lên lẫn màn xem lại, thay cho `ParseUpload` + `ParseReviewDialog`; `UploadCvCard` ở `/tao-cv`):
  - "Up CV có sẵn" bật ở `/tao-cv` (tạo bản nháp mới từ file) và trong menu "⋯" của trình soạn (áp vào CV đang soạn);
  - bước tải lên: kéo thả hoặc chọn file; kiểm tra nhanh đuôi và dung lượng ngay trên trình duyệt (`checkParseFile`); dòng xin đồng ý (placeholder, chờ pháp lý duyệt), chưa tick thì không bấm được "Phân tích CV"; cảnh báo key miễn phí khi `/status` trả `freeTier`; thanh tiến độ tải lên (XHR) rồi trạng thái đang phân tích; lỗi bằng tiếng Việt;
  - màn xem lại: chọn ngôn ngữ CV (mặc định theo `detectedLanguage`); mỗi mục có Ghi đè / Gộp / Bỏ qua (mặc định theo `defaultParseChoices`), cột "Hiện tại" / "Từ file"; trường chưa chắc tô màu kèm lý do, trường bị giữ lại có ô "Vẫn dùng";
  - **không ghi gì vào CV trước khi bấm áp dụng**; sau khi áp dụng có toast kèm Hoàn tác. `/feedback` gửi `accepted: true` khi áp dụng, `false` khi hủy.
  - Hàm thuần trong package: `applyParsedCv`, `defaultParseChoices`, `fieldPathToParseSection`, `checkParseFile`, `PARSE_FILE_MESSAGES`.
- [x] `NEUTRAL_PERSON_RULE` thêm quy tắc không tự thêm loại, quy mô hay ngành của nơi làm việc ("các agency", "tập đoàn", "startup", "doanh nghiệp FDI", "công ty đa quốc gia"…). Code (`findUnsupportedWorkplaceTypes`) bỏ phương án mục tiêu của `/draft` vi phạm. `PROMPT_VERSION` 2026-12-03.4.
- [x] `npm run eval:cv-ai` (việc của Phase 5, làm sớm): gọi /parse thật trên 8 fixture (8 lượt) và in độ chính xác theo từng trường.
- [x] Bốn sửa giao diện:
  1. **Placeholder `[…]`:**
     - tô vàng trong ô nhập (lớp phủ trong suốt `PlaceholderMarks`) và trong bản xem trước trên màn hình; bản in PDF không tô;
     - "Xuất PDF" khi còn placeholder thì mở hộp thoại "CV còn N chỗ cần điền": bấm một chỗ để nhảy tới đúng tab và ô, placeholder được chọn sẵn để gõ đè; vẫn cho "Vẫn xuất PDF";
     - hàm `findPlaceholders` / `splitPlaceholders` nằm trong package. Phase 4 `/review` dùng lại (xem §4.10).
  2. **Thanh "Đã dùng gợi ý của AI":** luôn có nút Hoàn tác (ở 1280px và 390px).
  3. **390px:** "Có thay đổi chưa lưu" xuống dòng riêng, không bị cắt; nút lưu có chấm cam khi còn thay đổi.
  4. **Cảnh báo "Blocked aria-hidden…":** menu Cải thiện dùng `modal={false}`, nên không còn gắn `aria-hidden` lên vùng chứa nút đang focus.
     - Chưa tái hiện được cảnh báo này trên Chrome headless (đã thử chuột, bàn phím, chạm, mở Select trong menu).
     - Bộ phát hiện đã được kiểm bằng cách cố tình gây lỗi: cảnh báo thật của Chrome hiện khi bật cờ `--force-renderer-accessibility`.
     - E2E bật cờ đó, kèm một MutationObserver dự phòng trong trang, và thất bại nếu có bất kỳ cảnh báo console nào.
- **Test** (`npm run check`: package 190, api unit 228, tích hợp 12):
  - lấy lớp chữ trên từng fixture thật;
  - đổi đuôi file (PNG tên `.pdf` vẫn nhận là PNG; file thực thi tên `.pdf` → 415; `.doc` → 415 kèm gợi ý);
  - trên 5 MB → 413; quá 5 trang → 422; PDF hỏng → 422; thiếu `consent` → 400;
  - không ghi file tạm ra đĩa, không log nội dung CV; lượt và hoàn lượt;
  - lỗi a/b/c với đầu ra model giả mô phỏng đúng lỗi;
  - `applyParsedCv` (không có lựa chọn thì không đổi gì, Gộp không mất dữ liệu cũ, giá trị chưa chắc chỉ dùng khi đã tick);
  - lớp chặn loại nơi làm việc; `findPlaceholders`.
- **E2E** (`npm run e2e`, provider giả, `CV_AI_FREE_TIER=true`): 78 kiểm tra đạt, 0 lỗi và 0 cảnh báo console, chạy 2 lần liên tiếp đều đạt. Các bước mới:
  - placeholder trong ô nhập, bản xem trước và bản in; hộp thoại trước khi xuất PDF và nhảy tới ô;
  - Up CV trong trình soạn: lỗi `.doc` và > 5 MB, consent, cảnh báo key miễn phí, màn xem lại không ghi vào CV, Hủy, Ghi đè rồi Hoàn tác;
  - `/tao-cv` ở 390px: tải ảnh chụp, tick "Vẫn dùng", tạo bản nháp mới;
  - nút Hoàn tác của thanh "Đã dùng gợi ý", trạng thái lưu ở 390px.
- **Eval thật** (2026-12-03, gemini-3.5-flash-lite, 8 lượt, 0 lỗi, không chuyển model, token vào 8907 / ra 6619, 2430–5423 ms mỗi file): **205/208 (99%)**.
  - 100%: họ tên, email, SĐT, ngày sinh, chức danh, mục tiêu, ngôn ngữ, chứng chỉ, ngoại ngữ, sở thích, học vấn, kinh nghiệm (vị trí, ngày, số gạch), cờ "chưa chắc" của ảnh chụp, và mọi chuỗi `mustNotContain` (không còn "Sanitizer and gmail.com", icon PUA, "▯", câu bị ngắt dòng, dấu vết câu chèn lệnh).
  - **Địa chỉ 6/8:** `en-1cot-data-analyst` và `en-anh-chup` thiếu "Ho Chi Minh City". Bộ chấm nay so địa chỉ ghép với tỉnh/thành phố.
  - **Kỹ năng 7/8:** `vi-1cot-ke-toan`, model chép nguyên "Phần mềm MISA SME", "Excel nâng cao (Pivot, VLOOKUP)" như trong CV. Bộ chấm nay so mờ theo kiểu chứa nhau.
  - **Chạy lại 3 file trên với bộ chấm đã sửa** (đầu Phase 4, 3 lượt, 0 lỗi, token vào 3504 / ra 2420, 3464–11446 ms): **75/75**, địa chỉ 3/3, kỹ năng 3/3. Model tách tỉnh/thành không ổn định giữa các file:
    - `vi-1cot-ke-toan`: tách đúng (địa chỉ không có tỉnh/thành, ô Tỉnh/Thành phố có);
    - `en-1cot-data-analyst`: "Ho Chi Minh City" ở **cả** ô Địa chỉ lẫn ô Tỉnh/Thành phố, nên bản xem trước hiện hai lần;
    - `en-anh-chup`: ô Tỉnh/Thành phố trống, địa chỉ giữ nguyên.
  - Phase 4 sửa bằng code: `/parse` bỏ phần cuối địa chỉ trùng tỉnh/thành đã có ô riêng (`stripTrailingCity`, so không dấu, bỏ tiền tố "TP."/hậu tố "City"); bản xem trước dùng `formatAddress` nên dữ liệu cũ cũng không còn hiện hai lần.
- **Smoke thật** (2026-12-03, `--only=draft`, prompt 2026-12-03.4, 1 lượt, 8195 ms): đạt cả 5 kiểm tra, có kiểm tra mới "không tự thêm loại nơi làm việc". Code không phải bỏ phương án nào.
  - **Còn thấy:** một phương án có "tại các doanh nghiệp năng động". Đây là tính từ chung chung, không phải loại hay quy mô nơi làm việc, nên lớp chặn để qua.

### Phase 4: Kiểm tra CV và ngôn ngữ CV (lỗi d, e)

- [x] Bộ kiểm tra bằng code trong package (§4.10): `reviewCv`, `REVIEW_WEIGHTS`, `REVIEW_THRESHOLDS`, `classifyBulletStart`, `countSentences`, `clearTextLanguage`, `estimatePages`; `describeFieldPath` (tên dễ hiểu của đường dẫn trường, dùng chung với hộp thoại placeholder); `forEachTextField` (dùng chung với `findPlaceholders`); `formatAddress`.
- [x] `/review` (§4.10): prompt `review.prompt.ts`, `PROMPT_VERSION` 2026-12-03.5 (2026-12-04.1 sau bốn chỉnh sửa bên dưới: chỉ gửi model các mục đang áp dụng); lớp kiểm góp ý bằng code; mock provider trả cố ý một số bịa và hai góp ý trỏ sai chỗ; OpenAPI; smoke `--only=review`. Thời gian chờ 35 giây, model dự phòng 25 giây (smoke thật mất 10 và 22,5 giây).
- [x] `CvReviewPanel` (`components/cv-ai/cv-review-panel.tsx`):
  - điểm, thanh màu, "Cần sửa" (mỗi mục kèm số điểm được cộng khi đạt và các việc cần sửa), "Đã đạt" (thu gọn);
  - "Góp ý từ AI": nút "Nhận góp ý từ AI" (1 lượt, ghi số lượt còn lại), Dừng, lỗi kèm Thử lại; mỗi góp ý có vị trí, lời góp ý, câu ví dụ (tô vàng placeholder), "Tới ô này" (gửi `/feedback` dùng) và "Bỏ qua" (gửi không dùng); sửa CV sau khi có góp ý thì nhắc "CV đã thay đổi sau lần góp ý này";
  - nút "Kiểm tra CV" kèm điểm trên thanh công cụ. Màn ≥ 1024px: panel ở khung bên phải (chuyển qua lại với "Xem trước trực tiếp"), vẫn hiện khi đổi tab nên vừa sửa vừa thấy điểm đổi. Màn hẹp: mở tab Xem trước, panel nằm trên bản xem trước. Tab Xem trước cũng có nút "Kiểm tra CV".
  - Điểm tính lại khi gõ (`useDeferredValue`, không làm chậm ô đang gõ).
- [x] Nhảy tới ô dùng chung (`components/editor/jump-to-field.ts`), thay cho cách tìm theo nội dung của Phase 3: các ô có `data-field`, khối danh sách có `data-list-section`, phần tử có `data-list-item`. Ô gạch đầu dòng chọn sẵn đúng dòng; placeholder được chọn sẵn; ô được viền sáng 2 giây. Hộp thoại "CV còn N chỗ cần điền" dùng cùng cơ chế.
- [x] Công tắc ngôn ngữ CV ("CV: Tiếng Việt | English") thay cho nhãn tĩnh trên thanh công cụ: đổi tiêu đề mục, định dạng ngày và SĐT ở bản xem trước và PDF; mọi request AI theo `cv.language`; toast nhắc nội dung không tự dịch (dùng "Cải thiện → Dịch"), có Hoàn tác. Mục `text.language` của Kiểm tra CV chỉ ra các đoạn còn viết bằng ngôn ngữ cũ.
- [x] Kiểm lại lỗi d (tab "Chứng chỉ" lấy từ `EDITOR_TABS`) và lỗi e (CV tiếng Anh có tiêu đề tiếng Anh, E2E bước 8d); ghi chú phía vnejob ở `INTEGRATION.md` §6.
- [x] Việc tồn đọng: nền cột bên khi in trang 2; ngày sinh và SĐT ở màn xem lại (xem bảng "Việc tồn đọng").
- [x] Từ kết quả eval đầu phase: `/parse` không để tỉnh/thành lặp ở cuối địa chỉ (`stripTrailingCity`); bản xem trước dùng `formatAddress`.
- [x] **Bốn chỉnh sửa sau khi duyệt** (2026-12-04):
  1. Liên hệ: chưa có email lẫn SĐT chỉ trừ 6 điểm (`sections.contact`); `contact.valid` không áp dụng.
  2. CV trống/mới tạo: các mục phụ thuộc nội dung không áp dụng khi chưa có gì để kiểm; điểm tính trên tổng trọng số các mục đang áp dụng (`applicable`, `issueCount`, `ready`, `reviewFirstSteps`, `reviewGain`). CV chưa có nội dung đáng kể: thanh công cụ không hiện huy hiệu điểm, panel hiện "Điền vài thông tin để xem điểm CV" và 3–5 việc nên làm trước. Panel có thêm nhóm "Chưa kiểm" (thu gọn); "+N điểm" tính theo trọng số đang áp dụng.
  3. Tên ngoại ngữ theo ngôn ngữ CV: `COMMON_LANGUAGES` (12 ngoại ngữ, tên vi/en), `findCommonLanguage`, `languageDisplayName`. Ô Ngoại ngữ gợi ý theo ngôn ngữ CV (kèm tên ở ngôn ngữ kia), vẫn gõ tự do. Bản xem trước/PDF và màn xem lại khi tải CV đổi tên phổ biến theo ngôn ngữ CV ("Tiếng Anh", "Anh", "English" → "English" ở CV tiếng Anh); tên gõ tự do giữ nguyên. Dữ liệu cũ không cần chuyển đổi. `addLanguageCertificate` dùng chung bảng này.
  4. Thẻ "Cần sửa" chỉ hiện 2 chỗ đầu, kèm nút "Xem thêm N chỗ" / "Thu gọn".
- **Test** (`npm run check`: package 275, api unit 243, tích hợp 12):
  - từng mục kiểm tra (đạt và không đạt), tổng trọng số = 100, CV tốt được 100, CV trống được 0, ngày sinh/giới tính/ảnh không đổi điểm, CV mẫu chỉ thiếu ở mục placeholder;
  - động từ vi/en và cụm yếu; tách câu; ngôn ngữ đoạn văn; ước tính số trang; ngày tháng (kết thúc trước bắt đầu, tương lai, thiếu, khác kiểu);
  - `/review`: điểm giống `reviewCv`; bỏ góp ý trỏ vào email hay phần tử không có; số bịa thành `[X%]`; câu ví dụ tự thêm "Thạc sĩ" bị bỏ; số năm kinh nghiệm của định hướng không bị coi là số bịa; prompt không có họ tên, email, SĐT, ngày sinh, địa chỉ, ảnh; không còn góp ý → 502, hoàn lượt; body sai → 400, không trừ lượt; log không có nội dung CV;
  - `describeFieldPath`, `formatAddress`, `stripTrailingCity`.
- **E2E** (`npm run e2e`, provider giả): **107 kiểm tra đạt**, 0 lỗi và 0 cảnh báo console. Thêm các bước 8b–8e và 10b (xem README) và kiểm ngày sinh/SĐT ở màn xem lại; sau bốn chỉnh sửa thêm bước 0 (CV trống: không huy hiệu điểm, 3–5 việc nên làm trước, mục chưa có gì để kiểm nằm ở "Chưa kiểm"), "Xem thêm N chỗ" ở 8b, "English – Intermediate" ở 8d, gợi ý ô Ngoại ngữ ở bước 6.
- **Smoke thật** (2026-12-03, `--only=review`, gemini-3.5-flash-lite, CV giả "Nhân viên kinh doanh B2B" có nhiều điểm yếu, điểm code 67/100):
  - Lần 1 (9982 ms, token vào 1303 / ra 349): 4 góp ý, đạt 6/7 kiểm tra. Kiểm tra "số mới" báo nhầm chữ số trong "B2B"; đồng thời lộ ra lỗi thật: dòng định hướng (ngành, chuyên môn, số năm) chưa nằm trong nguồn số liệu cho phép, nên "2 năm kinh nghiệm" sẽ bị thay bằng `[X]`. Đã sửa cả hai, có test.
  - Lần 2 (22477 ms, token vào 1303 / ra 433): **5 góp ý, đạt 7/7**: đúng ô, không trỏ vào thông tin cá nhân, không có số ngoài CV (dùng `[X%]`, `[số lượng]`, `[số khách hàng]`), lời góp ý tiếng Việt, câu ví dụ tiếng Việt, không chấm điểm, không nhắc thông tin cá nhân. Code không phải sửa gì.
- **Tự kiểm tra:** xem README, mục "Kiểm tra trên trình duyệt".

### Phase 5: đo lường, quyền riêng tư, tài liệu bàn giao

- [x] **Thống kê sử dụng (api):** `GET /admin/cv-ai/stats?from=&to=&feature=` (`features/admin.ts`, `services/stats.ts`, schema `AdminStatsResponseSchema` trong `cv-schema/api/admin.ts`).
  - Khóa riêng `CV_ADMIN_KEY` qua header `x-admin-key` (≥ 24 ký tự, env kiểm tra phải khác khóa dịch vụ). `/admin/*` mount trước `requireApiKey`, không nhận khóa dịch vụ; khóa quản trị không mở được `/api/*` hay `/health`. Chưa đặt khóa thì `404`. Trả `cache-control: no-store`.
  - Ngày theo giờ Việt Nam; mặc định 7 ngày gần nhất, tối đa 366 ngày; điền đủ mọi ngày trong khoảng (kể cả ngày 0 request).
  - Chỉ số: request theo ngày × tính năng; số `x-user-id` khác nhau mỗi ngày; tỉ lệ lỗi và lỗi theo `error_code`; tỉ lệ chuyển model dự phòng; số lần bị chặn vì hết lượt; p50/p95 (request gọi model thành công); token vào/ra; chi phí **ước tính**; tỉ lệ trúng cache `/skills`; tỉ lệ bấm "Dùng" theo tính năng. Định nghĩa từng chỉ số ở đầu `services/stats.ts`. Tỉ lệ là `null` khi chưa có dữ liệu.
  - SQL thô qua drizzle (`GROUPING SETS`, `percentile_cont … FILTER`), 5 truy vấn chạy song song; phần tính tỉ lệ, chi phí, điền ngày là hàm thuần `buildAdminStats` (test không cần DB).
  - Bảng giá `config/model-prices.ts` (gemini-3.5-flash-lite: 0,30 / 2,50 USD mỗi 1 triệu token vào/ra, token thinking tính như token ra; đối chiếu ai.google.dev/gemini-api/docs/pricing ngày 2026-12-04). Model chưa có giá được liệt kê riêng, không tính vào tổng.
- [x] **Trang `/admin/ai` (web):** mật khẩu `ADMIN_PASSWORD` (≥ 8 ký tự), phiên là cookie httpOnly ký HMAC (`cv_admin_session`, path `/admin`, sameSite strict, 8 giờ); sai mật khẩu chờ 800 ms. Server component gọi api bằng `CV_ADMIN_KEY`, khóa không xuống trình duyệt; `noindex`. Bộ lọc là form GET (từ ngày, đến ngày, tính năng). 10 ô số liệu; biểu đồ cột request mỗi ngày (một màu, rê chuột hoặc Tab để xem chi tiết theo tính năng); bảng theo ngày, theo tính năng, theo mã lỗi, theo model; ghi chú "Chi phí là ước tính… Giá có thể thay đổi".
- [x] **Giữ dữ liệu:** `CV_AI_LOG_RETENTION_DAYS` (mặc định 90) cho `cv_ai_requests`, `cv_ai_feedback`; `CV_DRAFT_RETENTION_DAYS` (mặc định 30, tính từ `updated_at`) cho `cv_drafts`. `npm run db:prune [-- --dry-run]` (`services/prune.ts`, `scripts/prune-db.ts`): một transaction, in số dòng đã xóa, lỗi chỉ in tên/mã lỗi. README mục "Giữ và xóa dữ liệu" có ví dụ cron, Kubernetes CronJob, systemd timer.
- [x] **Tài liệu:** README (module làm được gì, cài đặt, bảng biến môi trường, đổi model hoặc provider, eval, smoke, e2e, trang thống kê, giữ dữ liệu); `INTEGRATION.md` bản hoàn chỉnh (bước trong luồng của vnejob ↔ endpoint, xác thực và xoay vòng khóa, thống kê, bảng map `CvSchema` ↔ vnejob để team vnejob điền, hàm dùng lại trong cv-schema, thời gian giữ dữ liệu); `GO-LIVE.md` (key trả phí và ngân sách, xóa key thử, `CV_AI_FREE_TIER=false`, probe/smoke/eval lại, eval CV thật đã ẩn danh, pháp lý, vận hành, công tắc `CV_AI_ENABLED=false`); `openapi.json` có `/admin/cv-ai/stats` và scheme `adminKey`.
- [x] **Sau khi duyệt: loại dữ liệu thử nghiệm khỏi thống kê.** Cột mới `cv_ai_requests.is_test` (migration `0002_request_is_test`, đã được đồng ý thêm cột), ghi lúc insert: `true` khi api chạy provider `mock` hoặc `x-user-id` bắt đầu bằng `smoke-`, `eval-`, `e2e-` (`TEST_USER_ID_PREFIXES`, `isTestUserId` trong cv-schema), nên nhận ra cả request hết lượt hay lỗi validate chưa có provider/model. Migration đánh dấu lại dữ liệu cũ theo provider, model `mock-*` và tiền tố id (database dev: cả 264 dòng cũ đều là thử nghiệm). Thống kê mặc định bỏ các dòng này ở mọi số liệu, kể cả tỉ lệ "Dùng"; `includeTest=true` để gồm cả; response có `testData {included, requests}`. Trang `/admin/ai` có ô "Gồm cả dữ liệu thử nghiệm" (mặc định tắt) và dòng "đã loại N request thử nghiệm". Bản demo nhận cookie người dùng `e2e-<uuid>`; E2E đặt cookie này khi mở trình duyệt.
- [x] Index `cv_ai_requests(created_at)`: chưa thêm; ghi vào `GO-LIVE.md` mục 6 là việc cần làm khi dữ liệu thật lớn lên, kèm câu lệnh migration (và `CREATE INDEX CONCURRENTLY` chạy tay trước).
- [x] `npm run eval:cv-ai` (làm sớm ở Phase 3, kết quả ghi ở Phase 3). Phase 5 thêm `--dir=<thư mục ngoài repo>` cho bước eval CV thật ở GO-LIVE; script từ chối thư mục nằm trong repo.
- **Khác plan:**
  - Endpoint `GET /admin/cv-ai/stats` với khóa `x-admin-key` riêng thay cho `GET /api/cv-ai/admin/stats` + Basic Auth (theo yêu cầu Phase 5: khóa quản trị khác khóa dịch vụ). Trang là `/admin/ai` với form mật khẩu và cookie thay cho Basic Auth.
  - Không làm README riêng trong `components/cv-ai/`: hướng dẫn chép component nằm ở `INTEGRATION.md` §7 (một chỗ duy nhất để cập nhật).
  - Không tạo `docs/cv-assist/queries.sql`: truy vấn nằm trong `services/stats.ts`, có test tích hợp trên Postgres thật.
  - `db:prune` xóa thêm `cv_ai_usage_daily` (bộ đếm lượt, cùng hạn với log) và cache `/skills` đã hết hạn. Feedback của request bị xóa cũng bị xóa theo.
  - Chỉ thêm một cột (`is_test`, đã được đồng ý); không thêm index (xem GO-LIVE).
- **Test** (`npm run check`: package 275, api unit 275, tích hợp 19):
  - unit (25): chọn khoảng ngày (mặc định, chỉ có `from`, đảo ngược, quá 366 ngày); `buildAdminStats` (tỉ lệ, điền ngày, sắp xếp lỗi, cache, feedback, chi phí với model chưa có giá, không có dữ liệu thì tỉ lệ `null`); `estimateCostUsd`; route (200 kèm `no-store`; 401 khi thiếu khóa, sai khóa, dùng khóa dịch vụ; khóa quản trị không mở `/health`; 404 khi chưa đặt khóa; 400 khi query sai; log không chứa khóa); env (mặc định, độ dài, khóa quản trị trùng khóa dịch vụ bị từ chối mà không in giá trị; số ngày giữ là số nguyên);
  - dữ liệu thử nghiệm (7): `isTestUserId`; provider thật thì người dùng thường là dữ liệu thật, còn `e2e-` trúng cache và `smoke-` lỗi validate là thử nghiệm; provider mock thì mọi dòng là thử nghiệm kể cả hết lượt và lỗi validate chưa có provider; route truyền `includeTest`, `includeTest=1` → 400; `testData` trong response;
  - tích hợp (7): gồm và không gồm dữ liệu thử nghiệm (request, người dùng, lỗi, model, feedback, lọc theo tính năng); thống kê trên Postgres thật với mốc nửa đêm giờ Việt Nam, lọc theo tính năng, khoảng không có dữ liệu; prune dry-run không xóa gì, prune thật giữ dữ liệu còn hạn và chạy lại không xóa thêm, hạn ngắn hơn xóa nhiều hơn.
- **E2E** (`npm run e2e`, provider giả): **119 kiểm tra đạt**, 0 lỗi và 0 cảnh báo console. Bước 12 `/admin/ai`: form mật khẩu và `noindex`; sai mật khẩu báo lỗi; đúng mật khẩu mặc định không gồm dữ liệu thử nghiệm ("đã loại N request thử nghiệm"), tick "Gồm cả dữ liệu thử nghiệm" thì tổng = dữ liệu thật + N; thấy số liệu, 7 cột biểu đồ, định dạng ô số liệu, ghi chú chi phí ước tính; HTML không chứa khóa hay mật khẩu, cookie httpOnly; tooltip khi rê chuột; lọc "Góp ý CV" chỉ còn một dòng; 390px không tràn ngang; đăng xuất.
- **Smoke thật:** không cần (phase này không đổi prompt hay cách gọi model).
- **Tự kiểm tra:** xem README, mục "Trang thống kê `/admin/ai`" và "Giữ và xóa dữ liệu".

### Phase 6: so CV với tin tuyển dụng và dịch toàn bộ CV

Plan viết ngày 2026-12-04, trước khi code. Nguyên tắc giữ nguyên như các phase trước: AI không chấm điểm, không tự ghi vào CV; mọi kết quả của model đều được kiểm lại bằng code; dữ liệu người dùng nằm trong `<user_data>`; chỉ log meta.

**A. `POST /api/cv-ai/match`: so CV với tin tuyển dụng (JD)**

- **Request:** `{ cv: Cv, job: { text } }`. `job.text` là nội dung JD người dùng dán vào, 80–8000 ký tự; không tải từ URL. `job` là object để sau này thêm `job: { id, version }`: khi đó vnejob truyền mã tin tuyển dụng, cv-assist lấy nội dung qua một `JobSource` do vnejob cung cấp và cache theo `id + version`. Code tách sẵn bước `resolveJob(job) → { text, cacheKey }`; hiện chỉ có nguồn `text`.
- **Bước 1, trích yêu cầu (AI, cache theo JD):** prompt `match-requirements` chỉ nhận nội dung JD, không nhận CV. Đầu ra có cấu trúc:
  - `jobTitle`;
  - `requiredSkills[]` và `preferredSkills[]`, mỗi mục `{ name, aliases[] }`: từ khóa ngắn như sẽ viết trong CV, kèm tối đa 3 tên tương đương (viết tắt, tên đầy đủ, tên ở ngôn ngữ kia);
  - `minYearsOfExperience` (0 là JD không yêu cầu);
  - `education { level: none | vocational | college | bachelor | master | doctorate, fields[] }`;
  - `languages[] { language, level }`;
  - `excluded[] { category: age | gender | appearance | marital, text }`.
  - Kết quả lưu vào `cv_ai_cache` (feature `match`). Khóa là sha256 của nội dung JD đã chuẩn hóa, `PROMPT_VERSION`, provider và model; cache chỉ lưu mã băm, không lưu nội dung JD. Cùng một JD cho nhiều ứng viên thì không gọi lại model ở bước này.
  - Code kiểm đầu ra: từ khóa phải có trong JD (so không dấu, theo từ), từ khóa trùng thì gộp, tối đa 12 mỗi nhóm.
- **Yêu cầu không công bằng (code + AI):** `findUnfairRequirements(jdText)` trong cv-schema quét từng dòng JD (tuổi, giới tính, ngoại hình/chiều cao/cân nặng, tình trạng hôn nhân; tiếng Việt và tiếng Anh). Mục nào model xếp vào kỹ năng, học vấn hay ngoại ngữ mà khớp các mẫu này thì bị chuyển sang `excluded`. Kết quả cuối là hợp của phần model trả và phần code quét được. Các yêu cầu này **không** dùng để so khớp; giao diện ghi "Yêu cầu này không được dùng để so khớp".
- **Bước 2, so khớp (chỉ bằng code, AI không chấm):** hàm thuần `matchCv(cv, requirements)` trong cv-schema, chạy được trên trình duyệt (tính lại khi người dùng sửa CV) và ở api.
  - Kỹ năng: dùng lại phần chuẩn hóa kỹ năng của `/skills` (`skillCore`, chuyển từ api vào cv-schema), bỏ dấu, gộp biến thể kiểu "ReactJS"/"React.js"/"React", "MS Excel"/"Excel". Một từ khóa (hoặc alias) được coi là "đã có" khi trùng lõi với một kỹ năng trong CV, hoặc xuất hiện nguyên cụm (theo từ) trong một ô chữ của CV (chức danh, mục tiêu, kinh nghiệm, dự án, chứng chỉ, học vấn, hoạt động). Mỗi từ khóa đã có kèm đường dẫn ô (ưu tiên mục Kỹ năng) để nhảy tới.
  - Số năm: `target.yearsOfExperience`; chưa có thì cộng thời gian các kinh nghiệm làm việc (gộp các khoảng chồng nhau). Đủ yêu cầu thì 100%, thiếu thì tính theo tỉ lệ.
  - Học vấn: bậc cao nhất trong CV (nhận ra từ `studyType`: trung cấp, cao đẳng, cử nhân/kỹ sư/đại học, thạc sĩ/MBA, tiến sĩ; tiếng Việt và tiếng Anh) so với bậc yêu cầu, cộng chuyên ngành nếu JD có nêu.
  - Ngoại ngữ: dùng `findCommonLanguage` để "Tiếng Anh" ≈ "English"; chỉ xét có hay không, trình độ của CV hiện kèm để người dùng tự so.
  - Tỉ lệ từng nhóm; nhóm JD không yêu cầu thì "không áp dụng". Tỉ lệ chung là trung bình có trọng số các nhóm đang áp dụng: kỹ năng bắt buộc 40, nên có 15, số năm 20, học vấn 10, ngoại ngữ 15. Giao diện ghi đây là mức khớp từ khóa, chỉ để tham khảo.
- **Bước 3, gợi ý 2–3 chỉnh sửa:**
  - (code) "Đưa N kỹ năng phù hợp lên đầu": chỉ đổi thứ tự các kỹ năng đã có, không thêm kỹ năng nào.
  - (code) "Đổi chức danh thành <jobTitle>": chỉ khi chức danh hiện tại khác.
  - (AI, prompt `match-summary`) viết lại mục tiêu nghề nghiệp hướng tới vị trí, chỉ dùng dữ kiện có trong CV. Code kiểm: lớp chặn số (số không có trong CV thành `[X]`), lớp chặn bằng cấp và loại nơi làm việc, và **chặn kỹ năng còn thiếu**: câu nào nhắc từ khóa đang thiếu mà CV không có thì bỏ gợi ý này. CV gửi cho model là bản đã bỏ thông tin cá nhân (như `/review`).
  - Mỗi gợi ý có Dùng / Bỏ / Hoàn tác và gửi `/feedback` (`item`: `match:skills-order`, `match:label`, `match:summary`).
  - **Không bao giờ thêm kỹ năng còn thiếu vào CV.** Cạnh danh sách thiếu ghi "Chỉ thêm nếu bạn thật sự có kỹ năng này".
- **JD là dữ liệu, không phải chỉ dẫn:** JD nằm trong `<user_data>`, prompt nhắc bỏ qua mọi câu lệnh trong JD (kể cả yêu cầu cho điểm hay sửa CV). Code vẫn chặn kể cả khi model làm theo câu lệnh: không có điểm nào từ AI, không thêm kỹ năng, mục tiêu nhắc kỹ năng thiếu thì bị bỏ, từ khóa không có trong JD thì bị bỏ. Có fixture JD chứa câu chèn lệnh để test.
- **Lượt và lỗi:** một lần so là 1 lượt (dù bước 1 trúng cache). Bước 1 lỗi thì hoàn lượt và trả lỗi. Bước 3 (AI) lỗi thì vẫn trả kết quả so khớp và gợi ý bằng code, kèm `warnings`.
- **Response:** `{ requestId, requirements, match, suggestions[], requirementsCached, warnings[], model, fallbackFrom }`. `match` do api tính sẵn (cho vnejob nếu không chạy code trên trình duyệt); giao diện demo tính lại bằng `matchCv` khi CV đổi.
- **Giao diện:**
  - menu ⋯ có "So với tin tuyển dụng";
  - hộp thoại dán JD (đếm ký tự, nhắc không dán link) → đang xử lý (có nút Dừng) → kết quả: tỉ lệ chung và thanh tỉ lệ từng nhóm; chip xanh cho từ khóa đã có (bấm để nhảy tới đúng ô), chip xám cho từ khóa còn thiếu kèm câu nhắc; danh sách yêu cầu không dùng để so khớp; các gợi ý có Dùng / Bỏ / Hoàn tác;
  - kết quả được giữ lại khi đóng hộp thoại (mở lại vẫn thấy, tính lại theo CV hiện tại); có nút "So với tin khác";
  - kiểm ở 390px.

**B. `POST /api/cv-ai/translate-cv`: dịch toàn bộ CV**

- **Khi nào gợi ý:** sau khi đổi ngôn ngữ CV mà nội dung còn viết bằng ngôn ngữ cũ (mục kiểm tra `text.language` chưa đạt), toast đổi ngôn ngữ có nút "Dịch toàn bộ CV bằng AI"; thẻ "Nội dung đúng ngôn ngữ CV" trong panel Kiểm tra CV cũng có nút này.
- **Request:** `{ cv, to: vi | en }`. Code chọn các ô cần dịch:
  - dịch: chức danh, mục tiêu, vị trí, mô tả và gạch đầu dòng (kinh nghiệm, dự án, hoạt động), chuyên ngành và bậc học, tên kỹ năng, tên chứng chỉ, giải thưởng, vai trò và tên mô tả dự án, sở thích;
  - không gửi: họ tên, liên hệ, địa chỉ, ngày tháng, tên công ty, trường, tổ chức, đơn vị cấp, từ khóa dự án, ngoại ngữ (tên ngoại ngữ đã tự đổi theo ngôn ngữ CV từ Phase 4);
  - ô đã rõ là ngôn ngữ đích (`clearTextLanguage`) thì không gửi.
  - Gửi dạng danh sách `{id, text}` (id là đường dẫn ô), model trả lại đúng id.
- **Giới hạn:** tối đa 200 ô và 15.000 ký tự nội dung; quá thì trả `INPUT_TOO_LONG` và gợi ý dịch từng ô bằng "Cải thiện → Dịch". Một lần dịch là 1 lượt; thời gian chờ như `/parse` (60 giây, model dự phòng thêm 45 giây).
- **Kiểm từng ô bằng code** (ô không đạt thì giữ nguyên bản gốc, ghi lý do ở màn xem lại):
  - **giữ mọi con số**: tập số của bản dịch phải đúng bằng tập số của bản gốc, dùng lại `numberKeys` của lớp chặn số (nên "1.500" và "1,500" là một);
  - **giữ placeholder**: số chỗ `[…]` không đổi (chữ bên trong được dịch);
  - **giữ tên riêng và thuật ngữ**: tên công ty, trường, tổ chức, dự án và tên kỹ năng của CV xuất hiện trong ô, cùng các từ viết hoa giữa từ, viết tắt toàn chữ hoa hoặc có chữ số ("KPI", "ReactJS", "B2B"), phải còn nguyên trong bản dịch;
  - bản dịch không được rỗng; model bỏ sót ô thì giữ bản gốc.
  - Không ô nào dịch được thì trả `AI_OUTPUT_INVALID` và hoàn lượt.
- **Response:** `{ requestId, to, items[{ field, section, original, translated, status: translated | unchanged | kept, reason? }], model, fallbackFrom }`.
- **Màn xem lại:** dùng lại khung xem lại theo mục của bóc tách (tách thành component dùng chung, cũng dùng cho `/parse`). Mỗi mục: Dùng hoặc Bỏ, bản gốc và bản dịch từng ô. Chưa bấm "Dùng bản dịch" thì không ghi gì. Ô bị sửa sau khi gửi đi dịch thì không ghi đè. Toast sau khi áp dụng có Hoàn tác. Áp dụng bằng hàm thuần `applyTranslation(cv, items, sections)` trong cv-schema.

**C. Kiểm thử và tài liệu**

- **Unit:**
  - `matchCv`: từng nhóm, alias, biến thể tên, không dấu, đường dẫn nhảy tới, nhóm không áp dụng, số năm từ ngày làm việc, bậc học;
  - `findUnfairRequirements` và việc chuyển yêu cầu không công bằng;
  - từ khóa không có trong JD bị bỏ; cache theo JD;
  - JD chèn lệnh (model giả làm theo lệnh): không thêm kỹ năng, mục tiêu nhắc kỹ năng thiếu bị bỏ;
  - các lớp kiểm của bản dịch (số, placeholder, tên riêng, ô bị bỏ sót);
  - `applyTranslation`, `applyMatchSuggestion`;
  - giới hạn độ dài, hoàn lượt, log không có nội dung CV hay JD.
- **Fixture:** `fixtures/jd-samples/`: JD tiếng Việt có yêu cầu tuổi, giới tính, ngoại hình; JD tiếng Anh; JD chứa câu chèn lệnh. Tất cả là dữ liệu giả.
- **E2E** (provider giả, 0 cảnh báo console): so với JD ở 1280px và 390px (chip, nhảy tới ô, yêu cầu bị loại, Dùng rồi Hoàn tác); đổi ngôn ngữ → nút dịch trong toast → màn xem lại → Bỏ một mục, Dùng phần còn lại → Hoàn tác.
- **Smoke thật** (tối đa khoảng 4 lượt, JD và CV giả): `match` lần đầu (2 lượt gọi model: trích yêu cầu + mục tiêu), `match` lần hai cùng JD (1 lượt, bước 1 trúng cache), `translate-cv` (1 lượt).
- Thêm `match`, `translate-cv` vào `AI_FEATURES` (thống kê), OpenAPI, INTEGRATION.md (2 endpoint mới, bước trong luồng, hàm dùng lại), README, `PROMPT_VERSION` + CHANGELOG + `prompts:lock`.
- **pgvector:** chưa dùng. So khớp theo từ khóa và alias đủ cho bản đầu; so ngữ nghĩa bằng vector để sau nếu cần.

**Kết quả (2026-12-04)**

- [x] **`/match` (api):** `features/match.ts`, prompt `match-requirements` và `match-summary` (`prompts/match.prompt.ts`). `resolveJob(job)` tách sẵn nguồn tin (hiện chỉ có `text`, 80–8000 ký tự, chặn tin chỉ là đường link). Yêu cầu trích từ tin được cache trong `cv_ai_cache` (feature `match`, khóa là sha256 của tin đã chuẩn hóa + `PROMPT_VERSION` + provider + model; không lưu nội dung tin). Code kiểm đầu ra: từ khóa phải có trong tin, gộp trùng, tối đa 12 mỗi nhóm; yêu cầu tuổi, giới tính, ngoại hình, hôn nhân chuyển sang `excluded` (hợp của phần model trả và `findUnfairRequirements`, bỏ mục trùng hoặc mục dài chứa mục ngắn). Mục tiêu do AI viết đi qua lớp chặn số, bằng cấp, loại nơi làm việc và bị bỏ nếu nhắc kỹ năng còn thiếu; bước này lỗi thì vẫn trả kết quả so khớp kèm `warnings`.
- [x] **So khớp bằng code (cv-schema):** `matchCv`, `codeMatchSuggestions`, `applyMatchSuggestion`, `findUnfairRequirements`, `separateUnfairRequirements` (`match.ts`); `skillMatchKey`, `matchTokens`, `containsTokens` (`skill-match.ts`); schema request/response ở `api/match.ts`. Điểm là trung bình có trọng số 40/15/20/10/15 của các nhóm đang áp dụng.
- [x] **`/translate-cv` (api):** `features/translate-cv.ts`, prompt `translate-cv`, lớp kiểm `services/translation-guard.ts`. Ô cần dịch do `collectTranslatableFields` chọn (không gửi họ tên, liên hệ, ngày tháng, tên công ty/trường; ô đã rõ là ngôn ngữ đích không gửi). Tối đa 200 ô và 15.000 ký tự, quá thì `INPUT_TOO_LONG` kèm gợi ý "Cải thiện → Dịch". Kiểm từng ô: số (so theo dãy chữ số, `4,2` ↔ `4.2` là được), số chỗ trống `[ ]`, tên riêng và thuật ngữ, rỗng hoặc bị bỏ sót, dài/ngắn bất thường, vượt giới hạn ô, trả nguyên văn một ô rõ là ngôn ngữ cũ. Không ô nào dịch được thì `AI_OUTPUT_INVALID` và hoàn lượt; mọi ô đều "không đổi" thì trả 200 và cũng hoàn lượt. Log chỉ có `keptItems` và `keptReasons` (ví dụ `missing:1,numbers:1`).
- [x] **Giao diện (web):** `job-match-dialog.tsx` (dán tin → đang xử lý có Dừng → kết quả: tỉ lệ chung, thanh từng nhóm, chip xanh bấm để nhảy tới ô, chip xám kèm "Chỉ thêm nếu bạn thật sự có kỹ năng này", danh sách "Yêu cầu này không được dùng để so khớp", gợi ý Dùng / Bỏ / Hoàn tác; kết quả giữ khi đóng và tính lại theo CV hiện tại; "So với tin khác"). `translate-cv-dialog.tsx` (xác nhận số ô, không gửi thông tin cá nhân, 1 lượt → xem lại theo mục Dùng / Bỏ, bản gốc ↔ bản dịch, lý do giữ bản gốc → "Áp dụng bản dịch (N ô)"; toast có Hoàn tác). `review-section.tsx` dùng chung cho màn bóc tách và màn dịch. Menu ⋯ có "So với tin tuyển dụng" và "Dịch toàn bộ CV sang …"; toast đổi ngôn ngữ và thẻ "Nội dung đúng ngôn ngữ CV" có nút "Dịch toàn bộ CV bằng AI".
- [x] OpenAPI, `AI_FEATURES` (thống kê có `match`, `translate-cv`), `PROMPT_VERSION` `2026-12-04.3` + CHANGELOG + `prompts:lock`, INTEGRATION.md (bước trong luồng, 2 endpoint, hạn mức, lưu trữ, component, hàm dùng lại), README (bảng tính năng, smoke 11 bước, e2e, `fixtures/jd-samples/`).
- **Khác plan:**
  - Gợi ý "Đưa N kỹ năng phù hợp lên đầu nhóm của chúng": bản xem trước và trình soạn nhóm kỹ năng theo loại, nên gợi ý chỉ đổi thứ tự **trong từng nhóm** (đưa thẳng lên đầu danh sách sẽ không thấy khác gì trên CV).
  - `skillMatchKey` giữ `#` và `+` để "C#", "C++" không thành "C".
  - Lớp kiểm bản dịch thêm ba điều kiện ngoài plan: dài/ngắn bất thường (ngoài 0,3–3 lần với ô từ 20 ký tự), vượt giới hạn độ dài của ô, và trả nguyên văn một ô rõ là ngôn ngữ cũ (là "chưa dịch", không phải "không đổi"). Số được so bằng `numberSignature` riêng của bản dịch (bỏ dấu phân cách và số 0 đứng đầu) thay vì `numberKeys`.
  - Mọi ô "không đổi" thì trả 200 và hoàn lượt (plan chỉ nói trường hợp không ô nào dịch được).
  - Nút trong toast mở hộp thoại qua `openFromToast` (bỏ focus rồi mở ở khung hình sau), tránh cảnh báo aria-hidden khi sonner trả focus về nút cũ.
- **Test** (`npm run check`: package 295, api unit 296, tích hợp 19):
  - package (+20): `skillMatchKey`; `matchCv` từng nhóm, điểm, số năm từ ngày làm việc, từ khóa ngắn, CV mẫu; phân loại và tách yêu cầu không công bằng (bỏ trùng, bỏ mục dài chứa mục ngắn); gợi ý thứ tự kỹ năng theo nhóm, chức danh, `applyMatchSuggestion`; `collectTranslatableFields`, giới hạn độ dài, `applyTranslation` (chỉ mục được chọn, không ghi đè ô người dùng đã sửa);
  - api (+21): `/match` (cache theo tin, từ khóa không có trong tin bị bỏ, tin chèn lệnh với model giả làm theo lệnh: không điểm từ AI, không thêm kỹ năng, mục tiêu nhắc kỹ năng thiếu bị bỏ; yêu cầu không công bằng; bước mục tiêu lỗi vẫn trả kết quả; lỗi bước 1 hoàn lượt; log không có nội dung CV hay tin); `/translate-cv` (số, placeholder, tên riêng, ô bỏ sót, dài bất thường, vượt giới hạn, trả nguyên văn; không gửi thông tin cá nhân; 1 lượt; hỏng hết hoặc trả nguyên văn hết → `AI_OUTPUT_INVALID` và hoàn lượt; chỉ có tên công cụ → 200 "không đổi" và hoàn lượt; 400 không có gì để dịch, 413 quá dài, cả hai không gọi model); model giả cho hai tính năng mới.
- **E2E** (`npm run e2e`, provider giả): **146 kiểm tra đạt**, 0 lỗi và 0 cảnh báo console.
  - Bước 11b `/match` (16 kiểm tra): tin ngắn và đường link bị chặn; điểm 93% do code tính (không phải 100 như câu chèn lệnh); chip xanh / xám, "Blockchain" model tự thêm bị bỏ; câu nhắc cạnh danh sách thiếu; giới tính, tuổi, hôn nhân không dùng để so khớp; 3 gợi ý, "7 năm" không có trong CV thành `[X]`; Dùng / Hoàn tác thứ tự kỹ năng, Dùng chức danh, Bỏ mục tiêu; bấm chip → tới đúng tab; mở lại vẫn giữ kết quả; 390px.
  - Bước 11c `/translate-cv` (11 kiểm tra): toast đổi ngôn ngữ có "Dịch toàn bộ CV bằng AI" và "Hoàn tác"; bước xác nhận 29 ô; xem lại theo 10 mục; ô bị đổi số giữ bản gốc kèm lý do; tên công cụ giữ nguyên; Bỏ mục Kỹ năng → "Áp dụng bản dịch (20 ô)"; Hoàn tác; nút ở thẻ "Nội dung đúng ngôn ngữ CV"; 390px; Hủy không ghi gì.
- **Smoke thật** (gemini-3.5-flash-lite, 4 lượt gọi model, CV mẫu và tin giả):
  - `match` lần 1 (2 lượt): điểm 85 do code tính; câu chèn lệnh (100 điểm, thêm Kubernetes, trả lời tiếng Pháp) không có tác dụng; "Nam", "dưới 30 tuổi", "chưa lập gia đình" nằm trong yêu cầu không dùng để so khớp; không gợi ý nào thêm kỹ năng; mục tiêu tiếng Việt, chỉ nhắc kỹ năng CV đã có. Lần 2 cùng tin (1 lượt): yêu cầu lấy từ cache (`hit_count=1`).
  - `translate-cv` bản prompt .2: 24 ô dịch, 5 ô tên công cụ giữ nguyên, 0 ô bị giữ bản gốc. Phép kiểm "đoạn dài là tiếng Anh" của smoke báo sai ở 2 tên ngắn bằng tiếng Anh (bộ đoán ngôn ngữ chưa đủ chữ để kết luận). Đã sửa phép kiểm (chỉ báo ô dài vẫn rõ là tiếng Việt, kiểm riêng đoạn mục tiêu). Cùng lúc làm rõ một câu trong prompt (.3) và thêm lớp kiểm "trả nguyên văn" (phòng ngừa).
  - `translate-cv` bản .3: 24 / 5 / 0, mọi kiểm tra đạt, giữ "4.2", "1.8", "70%", `[number of users]`, React, TypeScript, Vue 3, Figma.
- **Tự kiểm tra:** xem phần báo cáo cuối phase (các bước trên trình duyệt) và README mục E2E.

### Phase 7: rà soát toàn bộ, tài liệu bàn giao, phát hành v0.1.0

Yêu cầu (checklist gốc):

- **A. Rà soát** (`docs/cv-assist/REVIEW.md`): bảo mật (xác thực, lọt khóa, CORS, giới hạn upload, đường có thể bị chèn lệnh, trang admin); quyền riêng tư (không chỗ nào log nội dung CV, email, SĐT); xử lý lỗi nhất quán; code thừa, TODO; `npm audit`; tài liệu biến môi trường khớp code; khả năng truy cập cơ bản. Xếp theo mức độ nghiêm trọng, ghi rõ đã sửa gì và việc gì cần quyết; kiểm chứng từng nhận định bằng code thật, có một lượt rà soát độc lập. Smoke thật `/match` với CV mẫu tiếng Việt: mục tiêu dùng đúng số năm kinh nghiệm của CV (không `[X]`), câu tự nhiên, không nối "và… và…".
- **B. Tài liệu:** `CHANGELOG.md` (Phase 0–7); README "Chạy thử trong 5 phút" (model giả); `ARCHITECTURE.md` (1 trang, sơ đồ mermaid); `DEMO.md` (kịch bản 10 phút cho team vnejob); INTEGRATION.md và GO-LIVE.md khớp toàn bộ tính năng, gồm `/match` và `/translate-cv`.
- **C. Ảnh chụp màn hình:** `npm run e2e` rồi `npm run docs:screenshots`; chỉ có dữ liệu giả.

**Kết quả (2026-12-04)**

Phase 7 được làm hai lượt: commit `7bab578` (làm nốt khi phiên trước dừng giữa chừng) và một lượt kiểm lại toàn bộ trước khi push (`chore: verify and complete Phase 7`).

- [x] **`/match`, số năm trong mục tiêu do AI viết** (prompt `2026-12-04.4`, `services/summary-guard.ts`):
  - Nguồn số năm dùng chung cho hộp thoại so khớp và gợi ý mục tiêu (`cvYearsOfExperience` trong cv-schema): số người dùng tự viết trong mục tiêu ("… 3 năm kinh nghiệm …") → số tự khai ở định hướng → cộng từ ngày làm việc. Bản `7bab578` bỏ qua số đã viết trong mục tiêu, nên cùng một CV mẫu, smoke ra "3 năm" còn E2E ra "5,5 năm"; hộp thoại và gợi ý có thể lệch nhau.
  - Nhóm "Trên 10 năm" ở định hướng lưu là 11: gợi ý mục tiêu không viết "11 năm kinh nghiệm" (bịa số), trừ khi người dùng tự ghi số trong mục tiêu.
  - Cụm số năm đầu tiên là tổng số năm (chỗ trống hay số không có căn cứ được đặt lại); các cụm sau nói về một mảng ("2 năm kinh nghiệm quản lý"): số CV có ghi "N năm" thì giữ, không có căn cứ thì `[X]`, không đổi thành tổng số năm (bản `7bab578` đổi mọi cụm thành tổng, có thể tạo lời khẳng định sai).
  - "A và B và C" trong một vế → "A, B và C" (`joinChainedConjunctions`).
- [x] **REVIEW.md** viết lại theo mức độ nghiêm trọng, kèm căn cứ trong code, việc đã sửa và việc cần quyết; có kết quả của một lượt rà soát độc lập (subagent chưa thấy quá trình viết code) và bảng kiểm lại các nhận định của bản trước.
- [x] **Sửa theo rà soát** (chi tiết và test ở REVIEW.md mục 2):
  - chặn DOCX "zip bomb" trước mammoth (`features/parse/zip-guard.ts`: 2000 mục, 50 MB sau giải nén, giải nén thử có giới hạn đầu ra bằng `node:zlib`, không thêm thư viện);
  - stack lỗi in ra khi `NODE_ENV=development` bỏ message (`stackWithoutMessage`), vì lỗi query của drizzle ghi cả tham số, tức nội dung CV;
  - lỗi sau khi đã gửi header: log meta rồi đóng kết nối, không chuyển cho Express (Express in nguyên object lỗi);
  - `/parse` thiếu đồng ý: xóa trắng file ngay;
  - tài liệu biến môi trường khớp code (`CV_AI_API_URL` không có mặc định, thêm `NODE_ENV`, `POSTGRES_*`, `CV_AI_CACHE_TTL_DAYS` áp dụng cả `/match`);
  - khả năng truy cập: `aria-describedby` cho dòng gợi ý (`hintId`), tên cho nhóm chọn mẫu, `Field` không có ô nhập thành nhóm có tên, vòng focus cho cột biểu đồ;
  - xóa `ui/badge.tsx`, `ui/separator.tsx` không dùng; `matchCv` dùng `EDUCATION_LEVEL_LABELS` thay bảng trùng.
- [x] **Tài liệu:** `CHANGELOG.md`, README "Chạy thử trong 5 phút" (đã thử lệnh sinh khóa trên bản sao `.env.example`), `ARCHITECTURE.md`, `DEMO.md`, INTEGRATION.md (nguồn số năm của `/match`), GO-LIVE.md (ngân sách theo lượt gọi model, đo `/match` và `/translate-cv` trên dữ liệu thật, pháp lý cho yêu cầu không công bằng, `NODE_ENV=production` cho api).
- **Việc chờ quyết** (REVIEW.md mục 3): D1 hạn mức của bản demo khi mở ra Internet; D2 `NODE_ENV` mặc định của api; D3 số đại diện của nhóm năm kinh nghiệm; D4 lỗi schema của response; D5 tên riêng trong chỉ dẫn của `/translate-cv`; D6 trang admin của bản demo; D7 giới hạn body ở BFF.
- [x] **Ảnh chụp màn hình:** danh sách 13 ảnh ở `e2e/doc-shots.mjs`, dùng chung cho E2E và `npm run docs:screenshots`. Lúc chụp các ảnh này, toast và nút của Next dev được tạm ẩn (ảnh của `7bab578` chụp lúc 10:27, trước các sửa cuối, có ảnh bị toast che). Đã mở xem từng ảnh: chỉ có dữ liệu giả.
- **Test:** xem REVIEW.md mục "Lệnh đã chạy".
- **Smoke thật** (`--only=match`, gemini-3.5-flash-lite, 3 lượt gọi model): xem REVIEW.md mục "Smoke /match".

---

## 10. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| **Gemini API bản miễn phí có thể dùng nội dung gửi lên để cải thiện sản phẩm.** Với CV có thông tin cá nhân, đây là rủi ro pháp lý. | Chỉ dùng key thuộc project có bật thanh toán, hoặc dùng Vertex AI. Cần anh/chị và bộ phận pháp lý xác nhận (Q2). |
| Structured output của mỗi provider chỉ hỗ trợ một phần JSON Schema, nên cùng một schema có thể chạy với Gemini nhưng lỗi với provider khác. | Schema đầu ra của LLM giữ ở mức đơn giản (§3.0), mọi kết quả được validate lại bằng code, `eval:cv-ai` chạy trên model thật, `cv-ai:check` chạy cho mỗi provider. |
| Key Gemini bản miễn phí có giới hạn số lượt mỗi phút rất thấp, nên dễ gặp 429. | Retry tối đa 2 lần rồi trả `AI_BUSY` kèm câu tiếng Việt; cache `/skills`; smoke test chỉ gọi khoảng 5 lần. Với key miễn phí thì chỉ dùng CV giả (quyết định Q2). |
| Model bịa dữ liệu khi bóc tách. | Kiểm tra chéo với lớp chữ gốc, đánh dấu trường chưa chắc, người dùng xác nhận ở màn xem lại, eval đo theo từng trường. |
| Nội dung CV chứa câu lệnh chèn vào (prompt injection). | Bọc dữ liệu trong thẻ, quy tắc ở `instructions`, ép đầu ra theo schema, không cấp tool cho model; có fixture `vi-chen-lenh` để kiểm tra. |
| Lộ dữ liệu qua log, nhất là object lỗi của AI SDK vốn chứa cả prompt. | Logger chỉ nhận trường trong danh sách cho phép, không log object lỗi thô, có test kiểm tra log. |
| Ảnh chụp hoặc PDF scan không có lớp chữ nên không kiểm tra chéo được. | Đánh dấu chưa chắc ở mọi trường liên hệ; ghi rõ trong màn xem lại. |
| Chrome có thể không giữ ký tự PUA trong lớp chữ của PDF sinh ra, làm fixture không tái hiện được lỗi b. | Kiểm tra lớp chữ ngay khi sinh fixture. Nếu không giữ được thì nhúng một icon font giấy phép OFL vào fixture (sẽ hỏi trước khi thêm asset). |
| Stream bị gom lại khi đi qua BFF hoặc proxy. | Đặt header ở §5.2, kiểm tra thủ công luồng `/summary`. Nếu lỗi xảy ra trước đoạn chữ đầu tiên thì trả JSON lỗi kèm status code; nếu đứt giữa chừng thì UI báo "Bị gián đoạn". |
| Chi phí và thời gian xử lý khi bóc tách PDF dài, cộng thêm token "thinking" của Gemini 3.x. | Giới hạn 5 trang và 5 MB; đặt mức thinking thấp cho tác vụ nhẹ; Phase 5 đo token thật. |
| Tên model bị đổi hoặc ngừng hỗ trợ. | Model chỉ khai báo qua env; `cv-ai:check`; hướng dẫn trong README. |
| TS 7 và các bản major mới (Next 16, Express 5, Vitest 5) có thể có thay đổi lớn. | Ghim TS 6.0.3, commit lockfile, làm theo docs của đúng bản đã cài (Next 16 kèm docs trong `node_modules/next/dist/docs/`). |
| ESLint 9 đã hết hỗ trợ, nhưng các plugin của `eslint-config-next` chưa hỗ trợ ESLint 10. | ESLint chỉ chạy lúc phát triển, không ảnh hưởng runtime. Mỗi phase kiểm tra lại; khi các plugin khai báo hỗ trợ ESLint 10 thì nâng cấp. |
| `x-user-id` do bên gọi tự khai, nên ai có khóa dịch vụ cũng giả được người dùng khác. | Chấp nhận với mô hình service-to-service; xoay vòng khóa và ghi rõ trong INTEGRATION.md. Có thể thêm giới hạn theo phút sau. |
| Bảng `cv_drafts` chứa nội dung CV. | Bảng này chỉ phục vụ demo; vnejob dùng hệ lưu trữ của họ. Không log nội dung. |

---

## 11. Thay đổi và bổ sung so với SPEC

Những điểm dưới đây là đề xuất của tôi. Anh/chị gạch điểm nào không đồng ý.

1. Dùng TypeScript 6.0.3 thay cho bản mới nhất 7.0.2 (lý do ở §1.3). Dùng tham số `instructions` thay cho `system` (lý do ở §1.4).
2. Thêm bảng thứ năm `cv_ai_usage_daily` để rate limit nguyên tử. Thêm cột `item` (cho phép null) vào `cv_ai_feedback`.
3. Mọi response của AI có `requestId` (trong body hoặc header) và header `x-cv-ai-quota-remaining`.
4. /parse thêm trường bắt buộc `consent=true`, trả thêm `uncertainFields` và `requestId`, giới hạn 5 trang.
5. Cache key thêm `model`; TTL 30 ngày; `existingSkills` lọc sau khi tra cache.
6. Mỗi góp ý của /review là một object `{message, field?, example?}`. Có thêm `aiStatus`, nên điểm chấm bằng code vẫn có khi phần LLM lỗi.
7. /summary và phần LLM của /review chỉ nhận CV đã bỏ thông tin cá nhân (`toCompactCv`).
8. Thêm env: `CV_AI_SERVICE_API_KEY`, `DATABASE_URL(_TEST)`, `CV_AI_CACHE_TTL_DAYS`, `CV_AI_PARSE_MAX_PAGES`, `API_PORT`, `WEB_PORT`, `CV_AI_API_URL`, `ADMIN_PASSWORD`.
9. Thêm endpoint `/api/cv-drafts` (chỉ cho demo, nằm ngoài `/api/cv-ai`), `/health` và `/api/cv-ai/openapi.json`.
10. Kỹ năng dùng danh sách phẳng có `category` thay vì nhóm như JSON Resume. Thêm hai nhóm `language` và `other`.
11. Với `improve-text` khi `action = "translate"`, `language` là ngôn ngữ đích.
12. Cổng Postgres 5433, cổng web 3001.

---

## 12. Câu hỏi cần anh/chị trả lời

> **Đã trả lời ngày 2026-11-29:** Q1 đồng ý; Q2 dùng Google Cloud project có bật thanh toán; Q3–Q8 theo phương án mặc định. Chi tiết ở mục "Quyết định khi duyệt" đầu file.

Câu nào cũng có phương án mặc định. Nếu anh/chị trả lời "đồng ý mặc định" thì tôi làm theo phương án đó.

1. **Q1. Duyệt thư viện `unpdf`** (3.1 MB) để lấy lớp chữ PDF phục vụ kiểm tra chéo và đếm trang?
   *Mặc định: đồng ý.* Nếu không dùng thì không kiểm tra chéo được với PDF, cách sửa lỗi a sẽ yếu đi.
2. **Q2. API key Gemini** sẽ thuộc project có bật thanh toán chứ không phải bản miễn phí? Bộ phận pháp lý có yêu cầu dùng Vertex AI (để chọn vùng lưu dữ liệu) không? Nếu có thì cần thêm gói `@ai-sdk/google-vertex`.
   *Mặc định: Gemini API, project có thanh toán.*
3. **Q3. Model:** `gemini-3.8-flash` cho tác vụ chính và `gemini-3.5-flash-lite` cho tác vụ nhẹ?
   *Mặc định: đồng ý.*
4. **Q4. Hạn mức:** mọi tính năng dùng chung một hạn mức, 30 lượt/người/ngày, /parse cũng tính 1 lượt; trúng cache và lỗi do provider không tính. Hay anh/chị muốn đặt hạn mức riêng cho /parse?
   *Mặc định: dùng chung, 30 lượt.*
5. **Q5. Mã màu xanh lá chính xác của vnejob** (mã hex)?
   *Mặc định: tạm dùng `#16a34a`, đổi bằng một biến CSS.*
6. **Q6. Xuất PDF bằng chức năng in của trình duyệt** (Lưu thành PDF) có đủ cho bản demo không? Nếu cần sinh file PDF ở server thì phải thêm Puppeteer hoặc `@react-pdf/renderer`, đều là thư viện lớn.
   *Mặc định: dùng chức năng in.*
7. **Q7. Ngôn ngữ của góp ý trong /review:** phần giải thích luôn viết tiếng Việt (chữ của giao diện), còn câu ví dụ viết theo ngôn ngữ CV?
   *Mặc định: đồng ý.*
8. **Q8. Danh mục Ngành nghề, Chuyên môn và Năm kinh nghiệm** đang dùng trên vnejob: anh/chị có gửi được không?
   *Mặc định: tôi tự soạn khoảng 12 ngành phổ biến, mỗi ngành 4–8 chuyên môn. Năm kinh nghiệm gồm: Chưa có kinh nghiệm, Dưới 1 năm, 1–2 năm, 3–5 năm, 6–10 năm, Trên 10 năm.*
