# cv-assist: hướng dẫn tích hợp cho vnejob

> **Trạng thái:** cập nhật sau Phase 3 (Up CV có sẵn: `/parse`, màn xem lại, placeholder). Tài liệu được bổ sung sau mỗi phase và hoàn chỉnh ở Phase 5.
> Thiết kế chi tiết nằm trong [PLAN.md](PLAN.md).
> Tài liệu OpenAPI 3.1 nằm ở [openapi.json](openapi.json), sinh từ schema Zod; service đang chạy cũng phục vụ tại `GET /api/cv-ai/openapi.json`.

## 1. Quy định dữ liệu CV (bắt buộc)

- API key của nhà cung cấp LLM (mặc định là Gemini) **phải thuộc một Google Cloud project có bật thanh toán**. Bản miễn phí có thể dùng nội dung gửi lên để cải thiện sản phẩm, không chấp nhận được với dữ liệu CV.
- **Khi chưa có key trả phí: chỉ test bằng CV giả trong `fixtures/` của repo cv-assist. Tuyệt đối không dùng CV thật** của người dùng, của nhân viên, hay của chính người test.
- Đặt ngân sách và cảnh báo chi phí trong Google Cloud Billing cho project chứa key.
- apps/api không lưu và không log nội dung CV, email hay SĐT. Log chỉ chứa thông tin meta (tính năng, model, số token, thời gian xử lý). Phía vnejob cũng không nên log body của các request gửi sang cv-assist.
- Trước khi upload CV để bóc tách phải có dòng xin đồng ý xử lý dữ liệu. Nội dung dòng này do bộ phận pháp lý của vnejob duyệt (bản demo đang dùng câu tạm). `/parse` từ chối request không có `consent=true` (400 `CONSENT_REQUIRED`).
- File CV tải lên chỉ nằm trong bộ nhớ của apps/api trong lúc xử lý và bị ghi đè bằng 0 ngay khi xong. Không ghi xuống đĩa, không lưu vào database. Phía vnejob cũng không nên lưu file trên đường chuyển tiếp.
- Khi service còn dùng key miễn phí, đặt `CV_AI_FREE_TIER=true`: `/status` trả `freeTier: true` và giao diện upload phải cảnh báo không tải CV thật.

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
| `CONSENT_REQUIRED` | 400 | Chỉ ở `/parse`: chưa tick đồng ý. Giao diện nên khóa nút tải lên cho tới khi tick. |
| `FILE_TOO_LARGE` · `UNSUPPORTED_FILE` · `FILE_UNREADABLE` · `TOO_MANY_PAGES` | 413 · 415 · 422 · 422 | Chỉ ở `/parse`: hiện `message` (đã có cách khắc phục, ví dụ "File Word đời cũ (.doc) chưa được hỗ trợ. Hãy mở CV và lưu lại thành DOCX hoặc PDF…") và cho chọn file khác. Không trừ lượt. |
| `AI_INTERRUPTED` | (sự kiện trong stream) | Chỉ có ở `/summary`, khi stream bị cắt giữa chừng. Bỏ phần chữ đã nhận, hiện `message` ("AI bị gián đoạn khi đang viết. Vui lòng bấm Thử lại.") và nút Thử lại. Không trừ lượt. |

## 5. Endpoint hiện có (sau Phase 4)

| Endpoint | Dùng ở bước nào | Mô tả |
|---|---|---|
| `GET /health` | Giám sát | `{ status, db }`; trả `503` khi database lỗi. Cần `x-api-key`. |
| `GET /api/cv-ai/status` | Khi mở trình soạn | `{ aiEnabled, quota: {limit, remaining} \| null, freeTier }`: có hiện các nút AI hay không và số lượt còn lại hôm nay của `x-user-id` (cũng có trong header `x-cv-ai-quota-*`). `freeTier: true` khi service đang dùng key miễn phí (`CV_AI_FREE_TIER`), khi đó hộp thoại upload phải cảnh báo không tải CV thật. Không trừ lượt. Dùng để hiện "Còn N lượt hôm nay" ngay khi mở trang. |
| `POST /api/cv-ai/draft` | Ngay sau "Tiếp tục với AI" (bước gợi ý đầu tiên) | Vào: `{industry, specialization, yearsOfExperience, language, template}`. Ra: `{requestId, titles[], summaries[] (2–3 phương án), skills{professional[], tools[], soft[]}, certifications[{name, issuer}], model, fallbackFrom}`. Chỉ điền vào CV những gì người dùng chọn. Phương án mục tiêu tự thêm bằng cấp/trường học bị code bỏ; không còn phương án nào thì trả 502 `AI_OUTPUT_INVALID` (không trừ lượt). Chứng chỉ ngoại ngữ trong `certifications` (IELTS, TOEIC, JLPT…) nên điền vào mục Ngoại ngữ, xem `applyDraftSelection` bên dưới. |
| `POST /api/cv-ai/skills` | Tab Kỹ năng (chip gợi ý) | Vào: `{industry, specialization, yearsOfExperience, language, existingSkills[]}`. Ra: `{requestId, professional[], tools[], soft[], cached, model, fallbackFrom}`. Kỹ năng đã có (kể cả biến thể gần trùng như "Excel nâng cao" ≈ "Excel"), tên ngành và tên chuyên môn bị loại khỏi kết quả. Trúng cache thì không trừ lượt. |
| `POST /api/cv-ai/summary` | Nút "Gợi ý bằng AI" ở mục tiêu nghề nghiệp | Vào: `{cv: CvCompact, targetTitle, tone: professional \| friendly \| confident, language}`. Ra: **stream NDJSON**, xem mục "Stream của /summary" bên dưới. |
| `POST /api/cv-ai/rewrite-bullets` | Nút "Gợi ý bằng AI" ở ô gạch đầu dòng của Kinh nghiệm và Dự án | Vào: `{section: experience \| project, title, organization, text (≤ 3000 ký tự), language}`. Ra: `{requestId, bullets[], hasPlaceholders, model, fallbackFrom}`. Số liệu không có trong `text` bị code thay bằng `[X%]` / `[X]`; số được ghi là ước lượng ("khoảng 50 triệu") thì giữ từ ước lượng; kết quả nêu chung chung được thêm placeholder. Có placeholder thì `hasPlaceholders = true` và giao diện nên nhắc "Có chỗ cần bạn tự điền số liệu". |
| `POST /api/cv-ai/improve-text` | Menu "Cải thiện" của mục tiêu nghề nghiệp và các ô mô tả (kinh nghiệm, dự án, hoạt động) | Vào: `{text (≤ 3000 ký tự), action: fix \| professional \| shorten \| translate, language}`. Với `translate`, `language` là **ngôn ngữ đích** (placeholder cũng được dịch, ví dụ `[số năm]` → `[number of years]`); với `fix`, văn bản giữ nguyên ngôn ngữ gốc. Ra: `{requestId, text, model, fallbackFrom}`. |
| `POST /api/cv-ai/feedback` | Khi người dùng bấm Dùng / Bỏ / Hoàn tác | Vào: `{requestId, accepted, item?}`. Trả `204`. `requestId` phải thuộc đúng `x-user-id`, nếu không thì trả `404`. Bản demo gửi `item` dạng `work.highlights`, `skills.tools.2`, `summaries.1` (bước gợi ý của `/draft`)…; Hoàn tác gửi `accepted: false` với `item` có đuôi `.undo`. |
| `POST /api/cv-ai/parse` | "Up CV có sẵn" ở `/tao-cv` và trong trình soạn | **multipart**: `file` (PDF, DOCX, TXT, PNG, JPG; ≤ 5 MB; PDF ≤ `CV_AI_PARSE_MAX_PAGES` trang) và `consent=true`. Ra: `{requestId, cv, detectedLanguage, warnings[], uncertainFields[], source, model, fallbackFrom}`. Kết quả **không** được tự ghi vào CV: hiện màn xem lại, người dùng chọn rồi mới áp dụng. Xem mục "/parse" bên dưới. |
| `POST /api/cv-ai/review` | Nút "Nhận góp ý từ AI" trong panel Kiểm tra CV | Vào: `{cv}` (cả CV; ảnh nên gửi rỗng, server cũng bỏ). Ra: `{requestId, score, ready, checks[], suggestions[{field, section, message, example}], model, fallbackFrom}`. **Điểm không cần gọi API:** dùng `reviewCv(cv)` trên trình duyệt (xem mục "Kiểm tra CV" bên dưới). Một lần gọi = một lượt; không còn góp ý dùng được thì 502 `AI_OUTPUT_INVALID` (không trừ lượt). |
| `GET /api/cv-ai/openapi.json` | Tích hợp | Tài liệu OpenAPI. |
| `/api/cv-drafts` (GET, POST) và `/api/cv-drafts/{id}` (GET, PUT, DELETE) | **Chỉ cho bản demo** | Lưu bản nháp; vnejob dùng hệ lưu trữ của mình. |

### Kiểm tra CV: `reviewCv` và /review

**Điểm 0–100 và các mục kiểm tra** do hàm thuần `reviewCv(cv)` trong `@cv-assist/cv-schema` tính. Hàm chạy trên trình duyệt, không gọi API, không tốn lượt: gọi lại mỗi khi CV đổi (bản demo dùng `useDeferredValue` để không làm chậm ô đang gõ).

- Kết quả: `{score, ready, checks[{id, label, weight, applicable, passed, detail, issues[{field?, message, excerpt?}], issueCount}]}`. `label`, `detail`, `message` là câu tiếng Việt hiển thị được ngay.
- Trọng số ở `REVIEW_WEIGHTS`, ngưỡng ở `REVIEW_THRESHOLDS` (bảng đầy đủ ở PLAN.md §4.10). Điểm = trọng số các mục đạt / trọng số các mục đang áp dụng × 100. **Không dùng tuổi, ngày sinh, giới tính hay ảnh.**
- `applicable: false`: chưa có gì để kiểm (chưa có liên hệ, chưa có gạch đầu dòng, CV chưa đủ nội dung…). Mục này không tính vào điểm, cũng không phải "trượt": nên hiện riêng (demo: nhóm "Chưa kiểm", thu gọn).
- `ready: false`: CV gần như trống (chưa có họ tên, mục tiêu hay mục nào khác). Nên ẩn điểm, hiện "Điền vài thông tin để xem điểm CV" và `reviewFirstSteps(result)` (3–5 việc nên làm trước, mỗi việc có `field` để nhảy tới).
- `issues` tối đa 8 việc mỗi mục; `issueCount` là tổng số thật. Demo hiện 2 việc đầu, kèm "Xem thêm N chỗ" (N = `issueCount` − 2). `reviewGain(result, id)` cho số điểm được cộng nếu sửa đạt mục đó.
- `issues[].field` là đường dẫn trường ("work.0.highlights.2"). `fieldPathToSection(field)` cho biết tab; `describeFieldPath(field)` cho tên dễ hiểu ("Kinh nghiệm 1 · Gạch đầu dòng 3").
- `estimatePages(cv)` ước tính số trang A4 (đã hiệu chỉnh theo bản in của 4 mẫu trong demo; nếu mẫu của vnejob thưa/dày hơn nhiều thì chỉnh hằng số trong `review/review.ts`).

**Góp ý của AI** (`POST /api/cv-ai/review`) chỉ gọi khi người dùng bấm "Nhận góp ý từ AI":

- Server chạy lại `reviewCv`, rồi gửi cho model CV **đã bỏ** họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh và đường dẫn, kèm danh sách mục code đã thấy chưa đạt (chỉ các mục đang áp dụng).
- 3–5 góp ý, mỗi góp ý gắn với một ô (`field`, `section` = tab của trình soạn). `message` tiếng Việt; `example` (có thể rỗng) là câu viết lại bằng ngôn ngữ CV, chỉ dùng dữ kiện có trong CV, chỗ cần số là placeholder `[X%]`, `[số khách hàng]`… AI không chấm điểm.
- Code kiểm lại trước khi trả: bỏ góp ý trỏ vào ô không có hoặc ô thông tin cá nhân; số không có trong CV ở câu ví dụ thành `[X%]`/`[X]`; câu ví dụ tự thêm bằng cấp hay loại nơi làm việc bị bỏ.
- Bản demo: "Tới ô này" gửi `/feedback` `{accepted: true, item: "review:<field>"}`, "Bỏ qua" gửi `accepted: false`. Không có nút "Dùng" (góp ý là để người dùng tự sửa, AI không ghi vào CV).

**Nhảy tới ô** (`apps/web/src/components/editor/jump-to-field.ts`): trình soạn của demo đánh dấu ô bằng `data-field` (đường dẫn tính từ phần tử chứa nó, ví dụ `highlights`, `location.address`), khối danh sách bằng `data-list-section` và phần tử bằng `data-list-item`. `locateField(panel, path)` + `focusLocatedField(...)` cuộn tới, focus, chọn sẵn dòng gạch đầu dòng hoặc placeholder và viền sáng ô 2 giây. vnejob gắn các thuộc tính tương tự vào form của mình thì dùng lại được nguyên file.

### Stream của /summary

- Lỗi xảy ra **trước** chữ đầu tiên (hết lượt, AI tắt, provider lỗi…) được trả như mọi endpoint khác: JSON lỗi kèm HTTP status.
- Khi đã có chữ, response là `200` với `content-type: application/x-ndjson`; mỗi dòng là một sự kiện JSON:

```
{"type":"start","requestId":"…","model":"gemini-3.5-flash-lite","fallbackFrom":null}
{"type":"delta","text":"Kế toán tổng hợp có "}
{"type":"delta","text":"kinh nghiệm thực tế…"}
{"type":"done","requestId":"…"}
```

- Nếu bị gián đoạn giữa chừng, sự kiện cuối là `{"type":"error","code":"AI_INTERRUPTED","message":"…"}` thay cho `done`. Giao diện **bỏ** phần chữ đã nhận và cho bấm Thử lại; không ghép nửa cũ với nửa mới.
- Nếu viết xong mà có bằng cấp hoặc trường học không có trong CV (ví dụ "Cử nhân…" khi mục Học vấn trống), sự kiện cuối là `{"type":"error","code":"AI_OUTPUT_INVALID","message":"AI đã tự thêm bằng cấp hoặc trường học…"}`. Xử lý như trên; không trừ lượt.
- Vì vậy giao diện chỉ coi kết quả là xong khi nhận `done`.
- Tự chuyển model chỉ xảy ra trước chữ đầu tiên, nên một câu trả lời luôn do đúng một model viết.
- Người dùng bấm Dừng thì đóng kết nối (hủy `fetch`); cv-assist hủy luôn lệnh gọi model.
- Backend vnejob khi chuyển tiếp stream cần tắt nén và gom response (`Cache-Control: no-transform`, `X-Accel-Buffering: no` nếu qua nginx), nếu không chữ sẽ không hiện dần.
- Kiểu dữ liệu của từng sự kiện: `SummaryStreamEventSchema` trong `@cv-assist/cv-schema`.

### /parse: bóc tách CV có sẵn

**Request** (multipart/form-data, tên trường trong `PARSE_FORM_FIELDS`):

| Trường | Giá trị |
|---|---|
| `file` | Một file CV. Loại thật xác định bằng magic bytes, không theo đuôi file hay MIME. Nhận PDF, DOCX, TXT (UTF-8 / UTF-16 có BOM), PNG, JPG. |
| `consent` | Phải là chuỗi `true`. |

- Backend vnejob khi chuyển tiếp cần cho qua body khoảng 6 MB (file 5 MB cộng phần đầu multipart).
- Thời gian xử lý thường 3–6 giây. cv-assist đặt giới hạn 60 giây cho model chính (tính cả các lần thử lại), cộng 45 giây nếu phải chuyển model. Timeout phía vnejob nên đặt ít nhất 110 giây.
- **Kiểm tra trước trên trình duyệt:** `checkParseFile({name, size})` trong `@cv-assist/cv-schema` trả câu lỗi tiếng Việt (giống hệt câu của server, lấy từ `PARSE_FILE_MESSAGES`) hoặc `null`. `PARSE_ACCEPT` là giá trị cho thuộc tính `accept` của `<input type="file">`.

**Response:**

- `cv`: `CvSchema` đầy đủ, đã làm sạch (bỏ ký tự icon / "▯", nối dòng bị ngắt giữa câu, ngày `YYYY-MM`, SĐT `+84…`). `cv.language` là ngôn ngữ nhận diện được. Không có ảnh đại diện.
- `detectedLanguage`: `vi | en`. Đặt vào `cv.language`; người dùng vẫn đổi được ở màn xem lại.
- `warnings[]`: `{code, message, field?}`. `message` là câu tiếng Việt hiện thẳng cho người dùng. Mã nằm trong `PARSE_WARNING_CODES` (`ADDRESS_SUSPICIOUS`, `EMAIL_MISMATCH`, `NO_TEXT_LAYER`, `PHOTO_NOT_IMPORTED`, `DATE_UNREADABLE`…).
- `uncertainFields[]`: `{field, value, reason, applied}`.
  - `applied: false`: giá trị **bị giữ lại, không có trong `cv`**. Ví dụ: địa chỉ có dấu hiệu bị nhận nhầm, email/SĐT không khớp với file, họ tên/email/SĐT/địa chỉ đọc từ ảnh chụp. Màn xem lại hiện `value` kèm `reason` và ô "Vẫn dùng"; người dùng phải tick thì giá trị mới được dùng.
  - `applied: true`: giá trị đã có trong `cv`, chỉ cần tô màu kèm `reason` để người dùng kiểm tra (ví dụ tên công ty không tìm thấy trong file).
- `source`: `{kind, pages, hasTextLayer}`. `hasTextLayer: false` (ảnh chụp, PDF scan) nghĩa là không có gì để đối chiếu, nên kiểm tra kỹ hơn.

**Áp dụng vào CV:** giao diện **không bao giờ ghi vào CV trước khi người dùng xác nhận**. Các hàm thuần trong `@cv-assist/cv-schema` (có test):

- `PARSE_SECTIONS`, `PARSE_SECTION_LABELS`: các mục ở màn xem lại (Thông tin cá nhân, Mục tiêu nghề nghiệp, Kinh nghiệm…).
- `defaultParseChoices(current, parsed)`: lựa chọn mặc định của từng mục.
  - File không có mục đó: Bỏ qua.
  - CV hiện tại trống mục đó: Ghi đè.
  - Cả hai cùng có: Gộp, để không mất dữ liệu cũ.
- `applyParsedCv(current, parsed, {choices, language, acceptedUncertain})`: trả CV mới, không sửa `current`. Mẫu CV, định hướng và ảnh đại diện của CV hiện tại được giữ.
  - `acceptedUncertain` là các mục `applied: false` mà người dùng đã tick "Vẫn dùng".
  - Mục không có trong `choices` được bỏ qua.
  - Ghi đè một mục mà file không có dữ liệu thì giữ nguyên dữ liệu cũ.
- `fieldPathToParseSection(path)`: đường dẫn trường đổi sang mục ở màn xem lại (`basics.summary` → `summary`, `work.0.name` → `work`), dùng để đặt `warnings` / `uncertainFields` vào đúng mục.

Sau khi áp dụng, nên cho Hoàn tác (bản demo hiện toast kèm nút Hoàn tác) và gửi `/feedback` với `accepted: true`. Người dùng hủy ở màn xem lại thì gửi `accepted: false`.

### Placeholder `[…]` trong CV

Các gợi ý AI có thể để lại chỗ cần người dùng tự điền, ví dụ `[X%]`, `[tên công ty]`, `[số năm]`. Hàm trong `@cv-assist/cv-schema`:

- `PLACEHOLDER_PATTERN`, `hasPlaceholder(text)`, `splitPlaceholders(text)`: tách chuỗi thành các đoạn `{text, placeholder}` để tô màu.
- `findPlaceholders(cv)`: trả `{field, placeholder, context}[]` trên mọi trường chữ của CV.

Bản demo dùng các hàm này để:

- tô vàng placeholder trong ô nhập và bản xem trước trên màn hình (bản in không tô);
- khi bấm "Xuất PDF" mà CV còn placeholder thì hỏi lại "CV còn N chỗ cần điền". Bấm vào từng chỗ để nhảy tới đúng ô; vẫn cho xuất nếu người dùng muốn.

Mục `text.placeholders` của `reviewCv` dùng cùng hàm `findPlaceholders`, và cả hai chỗ nhảy tới ô bằng cùng một cơ chế (`jump-to-field.ts`).

### Dữ liệu CV gửi cho /summary: `CvCompact`

- Dùng `toCompactCv(cv)` trong `@cv-assist/cv-schema` để tạo. Bản rút gọn **không có** họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh hay đường dẫn; danh sách và đoạn văn dài được cắt bớt.
- Server kiểm tra lại bằng `CvCompactSchema`, nên gửi thừa trường định danh sẽ bị bỏ qua (không lọt vào prompt).

### Mục Ngoại ngữ trong CvSchema

- `cv.languages[]`: mỗi phần tử `{id, language, fluency, certificate}`.
  - `fluency`: `basic | conversational | intermediate | fluent | native` hoặc `null`; nhãn trong `FLUENCY_LABELS` (vi: Cơ bản, Giao tiếp, Khá, Thành thạo, Bản ngữ; en: Basic, Conversational, Intermediate, Fluent, Native).
  - `certificate`: chứng chỉ kèm điểm, chữ tự do, ví dụ "IELTS 7.0", "TOEIC 850", "JLPT N2".
- Nhóm kỹ năng `language` đã bỏ. Dữ liệu cũ có kỹ năng thuộc nhóm này đi qua `upgradeLegacyCv(raw)` để chuyển sang `languages[]`.
- Bản xem trước và PDF có mục riêng `NGOẠI NGỮ` / `LANGUAGES` (`SECTION_LABELS[cv.language].languages`).
- **Khi áp gợi ý của `/draft`:** dùng `applyDraftSelection(cv, selection)` trong `@cv-assist/cv-schema`. Chứng chỉ ngoại ngữ (`languageOfCertificate(name)` khác null) được ghi vào `languages[].certificate`: điền vào dòng ngoại ngữ đã có (nhận cả "Tiếng Anh", "English", "Anh"), hoặc thêm dòng mới với trình độ để trống. Chứng chỉ khác vào `certificates[]`. vnejob làm tương tự nếu không dùng hàm này.

**Lưu ý chung cho phía UI:**

- **AI không bao giờ tự ghi đè nội dung.** Kết quả trả về chỉ là đề xuất; giao diện hiện đề xuất kèm nút Dùng / Bỏ, rồi gửi `/feedback`.
- **Header của mọi response AI:**
  - `x-cv-ai-request-id`: dùng cho `/feedback`;
  - `x-cv-ai-quota-limit` và `x-cv-ai-quota-remaining`: dùng để hiện "Còn N lượt hôm nay";
  - `x-cv-ai-model`: model thực sự đã tạo ra kết quả; `x-cv-ai-model-fallback-from` chỉ có khi đã tự chuyển model.
- **Tự chuyển model:** tác vụ dùng model main (`draft`, `summary`, `rewrite-bullets`, và `professional`, `translate` của `/improve-text`) mà model main vẫn quá tải hoặc hết giờ sau các lần thử lại thì cv-assist tự gọi lại MỘT lần bằng model fast.
  - Body có `model` và `fallbackFrom` (null nếu không chuyển).
  - Vẫn chỉ trừ một lượt.
  - Phía vnejob không cần xử lý gì thêm; có thể dùng hai trường này để thống kê.

### Hạn mức

- Mỗi `x-user-id` có `CV_AI_DAILY_LIMIT_PER_USER` lượt mỗi ngày (mặc định 30), dùng chung cho mọi tính năng AI. Ngày tính theo giờ Việt Nam.
- **Không tính lượt:** trúng cache, lỗi do provider (`AI_BUSY`, `AI_PROVIDER_ERROR`, `AI_OUTPUT_INVALID`, `AI_TIMEOUT`, `AI_INTERRUPTED`), và dữ liệu không hợp lệ (kể cả file sai loại, quá lớn, quá số trang hay thiếu `consent` của `/parse`).
- **`/parse`:** mỗi lần bóc tách thành công tính một lượt, như mọi tính năng khác.
- **Vẫn tính lượt:** người dùng tự bấm Dừng khi `/summary` đã bắt đầu trả chữ (model đã chạy).
- Bộ đếm tăng bằng một câu lệnh nguyên tử trong Postgres, nên nhiều request cùng lúc không vượt hạn mức (đã có test tích hợp).

### Những gì được lưu và gửi cho LLM

- `cv_ai_requests` chỉ có thông tin meta: tính năng, provider, model, phiên bản prompt, số token, thời gian xử lý, trạng thái, mã lỗi. Không có nội dung.
- `cv_ai_cache` chỉ lưu tham số không định danh (ngành, chuyên môn, nhóm năm, ngôn ngữ) và danh sách kỹ năng gợi ý.
- `/skills` và `/draft` chỉ gửi ngành, chuyên môn, nhóm số năm (và mẫu CV với `/draft`).
- `/improve-text` và `/rewrite-bullets` gửi đúng đoạn văn người dùng chọn (kèm vị trí và tên công ty/dự án với `/rewrite-bullets`).
- `/summary` gửi `CvCompact` (không có thông tin liên hệ hay định danh) cùng chức danh mục tiêu.
- `/review` nhận cả CV nhưng chỉ gửi cho model phần đã bỏ họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh và đường dẫn (có test kiểm prompt). Log chỉ có số góp ý bị loại, số số liệu bị thay.
- `/parse` buộc phải gửi **cả file CV** (gồm họ tên, email, SĐT, địa chỉ), vì đó là việc cần làm: PDF và ảnh gửi nguyên file, DOCX gửi bản HTML (bỏ ảnh), TXT gửi nội dung chữ. Đây là lý do cần dòng xin đồng ý và key trả phí. Log chỉ ghi loại file, dung lượng, số trang và các con số đếm (số ký tự lỗi đã xóa, số trường bị giữ lại…).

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
  - Ngôn ngữ của CV cần được lưu thành một trường riêng (`cv.language`). `/parse` tự nhận diện và trả về `detectedLanguage`; trình soạn có công tắc "CV: Tiếng Việt | English" (thanh công cụ). Đổi ngôn ngữ chỉ đổi tiêu đề mục, định dạng ngày và SĐT, ngôn ngữ đầu ra của AI; nội dung đã viết **không** tự dịch (demo hiện toast nhắc dùng "Cải thiện → Dịch", có Hoàn tác). Mục `text.language` của `reviewCv` chỉ ra các đoạn còn viết bằng ngôn ngữ kia.
  - Địa chỉ trên CV nên ghép bằng `formatAddress(basics.location)`: không lặp tỉnh/thành khi ô Địa chỉ đã ghi.
  - Tên ngoại ngữ trên CV nên ghép bằng `languageDisplayName(item.language, cv.language)`: tên phổ biến ("Tiếng Anh", "Anh", "English", "tieng anh"…) hiện theo ngôn ngữ CV ("English" ở CV tiếng Anh), tên gõ tự do giữ nguyên. Gợi ý cho ô Ngoại ngữ lấy từ `COMMON_LANGUAGES` (`name.vi`, `name.en`). Không cần chuyển đổi dữ liệu đã lưu.
- **Liên quan tới lỗi b (ký tự "▯"):** bản xem trước và PDF nên vẽ icon bằng SVG thay vì icon font. Icon font nằm trong vùng ký tự Private Use; khi người dùng tải lại chính file PDF đó lên để bóc tách, các ký tự này biến thành "▯".

## 7. Chép các component AI sang vnejob

Các component trong `apps/web/src/components/cv-ai/` chỉ phụ thuộc vào shadcn/ui, `sonner`, `lucide-react` và `@cv-assist/cv-schema`. Chúng gọi API qua `createCvAiClient({ baseUrl })` trong `client.ts` (mặc định `baseUrl = '/api'`, tức gọi `/api/cv-ai/*` cùng origin qua BFF). vnejob chép cả thư mục rồi trỏ `baseUrl` tới route backend của mình.

| File | Vai trò |
|---|---|
| `client.ts` | Gọi API có kiểu; đọc stream NDJSON của `/summary`; đổi mã lỗi sang câu tiếng Việt (`aiErrorMessage`). |
| `ai-context.tsx` | `CvAiProvider`: gọi `/status` một lần, giữ số lượt còn lại (đọc từ header), khóa nút AI khi hết lượt hoặc AI tắt. |
| `use-proposal.ts` | Vòng đời một đề xuất: tải → đề xuất → Dùng / Bỏ → Hoàn tác, gửi `/feedback` ở mỗi bước. AI không ghi vào ô trước khi người dùng bấm Dùng. |
| `suggestion-panel.tsx` | Khung đề xuất với Dùng / Bỏ / Dừng / Thử lại; tô màu placeholder `[…]`. |
| `ai-text-field.tsx` | Ô văn bản dài có menu "Cải thiện" và (với mục tiêu nghề nghiệp) "Gợi ý bằng AI" dạng stream, chọn giọng văn. |
| `ai-bullets.tsx` | Nút "Gợi ý bằng AI" cho ô gạch đầu dòng (`/rewrite-bullets`). |
| `skill-suggestions.tsx` | Chip kỹ năng theo ba nhóm; bấm chip là thêm, có Hoàn tác. |
| `draft-suggestions.tsx` | Bước gợi ý sau "Tiếp tục với AI": chọn chức danh, một mục tiêu, các kỹ năng, chứng chỉ; "Áp dụng lựa chọn" / "Bỏ qua". |
| `cv-review-panel.tsx` | `CvReviewPanel` (điểm, Cần sửa / Đã đạt, góp ý của AI với "Tới ô này" / "Bỏ qua") và hook `useAiReview(cv, cvJson)` giữ trạng thái góp ý (để panel ở nhiều chỗ dùng chung). Điểm truyền vào từ `reviewCv`. |
| `parse-cv-dialog.tsx` | `ParseCvDialog`: hộp thoại "Up CV có sẵn" gồm bước tải lên (kéo thả, dòng xin đồng ý, cảnh báo key miễn phí, thanh tiến độ) và màn xem lại (Ghi đè / Gộp / Bỏ qua từng mục, trường chưa chắc, "Vẫn dùng", chọn ngôn ngữ). Nhận `current` và trả CV mới qua `onApply`; nhãn nút áp dụng truyền vào (`applyLabel`). |

`client.ts` có thêm `parse(file, {consent, onProgress, signal})`. Hàm này dùng `XMLHttpRequest` (vì `fetch` chưa báo được tiến độ tải lên), báo tiến độ dạng `{phase: 'upload' | 'processing', percent}` và trả lỗi `CvAiError` như các hàm khác. `ai-context.tsx` giữ thêm `freeTier` đọc từ `/status`.

Hai component phụ cho placeholder nằm trong `apps/web/src/components/editor/` (gắn với form của bản demo, chép nếu vnejob muốn cùng hành vi):

- `placeholder-marks.tsx`: lớp phủ tô vàng `[…]` trong ô nhập;
- `placeholder-check-dialog.tsx`: hộp thoại "CV còn N chỗ cần điền" trước khi xuất PDF;
- `jump-to-field.ts`: nhảy tới ô theo đường dẫn trường (xem mục "Kiểm tra CV").

## 8. Sẽ bổ sung

- Bảng "bước trong luồng của vnejob ↔ API cần gọi" (hoàn chỉnh ở Phase 5).
- Bảng map dữ liệu giữa `CvSchema` và model CV của vnejob; cột phía vnejob để team vnejob điền (xem trước bản thiết kế schema ở PLAN.md §3).
