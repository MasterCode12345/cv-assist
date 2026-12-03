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
npm run smoke:cv-ai    # /skills (2 lần, lần 2 lấy từ cache) + /improve-text với đủ 4 action
```

- **Cần:** đã điền key vào `.env`, đã chạy `npm run db:up` và `npm run db:migrate`.
- **Smoke test chỉ dùng dữ liệu giả** viết sẵn trong `apps/api/src/scripts/smoke-cv-ai.ts`. Nó in văn bản trước/sau để đánh giá chất lượng tiếng Việt, kèm model, số token và thời gian xử lý đọc từ `cv_ai_requests`.
- **Chi phí:** mỗi lần chạy tốn khoảng 5 lượt gọi model và dùng một `x-user-id` mới.
- **Key bản miễn phí:** giới hạn số lượt mỗi phút rất thấp, nên có thể gặp `AI_BUSY` (503). Đợi một phút rồi chạy lại.

- Web: http://localhost:3001/tao-cv. Thêm `?mau=vi` hoặc `?mau=en` vào URL trình soạn (`/tao-cv/soan/demo?mau=vi`) để mở sẵn CV mẫu (dữ liệu giả).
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
| `npm run check`                         | Cổng kiểm tra cuối mỗi phase: lint, format, typecheck, test, test tích hợp, build |

## Cấu trúc

```
apps/api/            Express 5: src/{app,server,container}.ts, config/, middleware/, db/ (Drizzle), lib/
  src/ai/                   gọi model (gateway, retry, mức suy nghĩ, provider)
  src/prompts/              prompt + PROMPT_VERSION + CHANGELOG
  src/features/             endpoint /api/cv-ai/* và /api/cv-drafts
  drizzle/                  migration SQL
apps/web/            Next.js 16 (App Router), Tailwind 4, shadcn/ui
  src/components/editor/    trình soạn CV (tab, form)
  src/components/preview/   bản xem trước A4 với 4 mẫu, dùng cho cả Xuất PDF
packages/cv-schema/  CvSchema, nhãn vi/en, định dạng ngày/SĐT, mã lỗi chung, CV mẫu
docker/              script khởi tạo Postgres (tạo database test)
docs/cv-assist/      SPEC, PLAN, INTEGRATION
```

## Ghi chú phiên bản

- **TypeScript 6.0.3**, chưa lên 7.x: `typescript-eslint` mới hỗ trợ tới TypeScript < 6.1.
- **ESLint 9.39.5**, chưa lên 10: `eslint-config-next` kéo theo `eslint-plugin-react`, `eslint-plugin-import` và `eslint-plugin-jsx-a11y`, ba plugin này chưa khai báo hỗ trợ ESLint 10. npm cảnh báo ESLint 9 đã hết hỗ trợ; ESLint chỉ dùng lúc phát triển, sẽ nâng cấp khi các plugin hỗ trợ.
- Next.js 16 kèm tài liệu ngay trong `node_modules/next/dist/docs/`. Khi sửa code web, đọc phần docs này vì API đã khác nhiều so với các bản cũ.
