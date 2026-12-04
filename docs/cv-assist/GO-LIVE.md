# Checklist trước khi chạy thật (go-live)

> Dành cho người triển khai module AI của trang tạo CV lên môi trường thật của vnejob.
> Đi lần lượt từ trên xuống, tick từng ô. Ô nào chưa tick thì chưa bật AI cho người dùng.
> Cài đặt và biến môi trường: [README](../../README.md). Cách gắn vào vnejob: [INTEGRATION.md](INTEGRATION.md).

## 1. Key của nhà cung cấp LLM và chi phí

- [ ] Tạo **key trả phí** trong một project riêng cho môi trường thật (không dùng chung project với key thử).
- [ ] Trong Google Cloud Billing (hoặc trang billing của provider khác) đặt **ngân sách tháng** và **cảnh báo chi phí** (ví dụ ở mức 50%, 90%, 100%), gửi về email hoặc kênh của người trực.
- [ ] Đặt `CV_AI_FREE_TIER=false`. Biến này chỉ đổi phần hiển thị: cảnh báo "không tải CV thật" ở màn Up CV sẽ ẩn đi. Nó **không** đổi được loại key: key thật phải là key trả phí.
- [ ] Khi ước tính ngân sách: mỗi lượt là một lần bấm của người dùng, nhưng một lượt `/match` gọi model tối đa 2 lần (trích yêu cầu của tin, được cache theo tin; và viết mục tiêu). `/parse` và `/translate-cv` gửi nhiều token nhất (cả CV).
- [ ] Đối chiếu lại bảng giá trong `apps/api/src/config/model-prices.ts` với trang giá của provider, sửa `MODEL_PRICES_CHECKED_AT`. Model nào chưa có giá thì trang `/admin/ai` sẽ ghi "chưa có giá". Chi phí ở đó chỉ là **ước tính**; số chính xác là hóa đơn của provider.

## 2. Dọn key thử và tạo khóa mới

- [ ] **Xóa (revoke) mọi key thử** của provider đã dùng khi phát triển: key miễn phí trong `.env` trên máy dev và key dùng cho smoke/eval. Xóa ngay trên trang quản lý key của provider, không chỉ xóa khỏi `.env`.
- [ ] Tạo mới `CV_AI_SERVICE_API_KEY` cho môi trường thật (`openssl rand -hex 32`). Không dùng lại khóa của máy dev. Đặt cùng giá trị ở cv-assist và ở backend vnejob.
- [ ] Tạo mới `CV_ADMIN_KEY` (khác khóa dịch vụ, ít nhất 24 ký tự). Chỉ backend quản trị được giữ khóa này.
- [ ] Mọi khóa nằm trong kho bí mật của hạ tầng hoặc biến môi trường của server, không nằm trong repo hay ảnh Docker. Kiểm tra `git log -p` không có khóa.
- [ ] Ghi lại lịch xoay vòng khóa (gợi ý: 90 ngày, và ngay khi có người rời nhóm).

## 3. Chọn lại model với key trả phí

- [ ] `npm run cv-ai:check`: xác nhận key hợp lệ và model trong `.env` tồn tại.
- [ ] `npm run cv-ai:probe -- --models=<model chính>,<model nhanh>`: mỗi model tốn **một** lượt. Xem lỗi 429/503, thời gian phản hồi và số token. Giới hạn của key trả phí khác key miễn phí, nên kết quả có thể khác lúc phát triển.
- [ ] Chốt `CV_AI_MODEL` và `CV_AI_MODEL_FAST` theo kết quả probe. Nếu đổi model, cập nhật bảng giá ở mục 1.
- [ ] `npm run smoke:cv-ai`: gọi model thật qua từng endpoint AI (trừ `/parse`) bằng dữ liệu giả (11 bước, khoảng 13 lượt). Không bước nào lỗi và mọi dòng "Kiểm tra" đều ✔ (gồm: `/match` bỏ qua câu chèn lệnh, không dùng yêu cầu tuổi/giới tính/hôn nhân, mục tiêu dùng đúng số năm của CV; `/translate-cv` giữ số, tên riêng, chỗ trống `[ ]`). Đọc lại chất lượng tiếng Việt.
- [ ] `npm run smoke:cv-ai -- --only=match,review --years-range` (3 lượt) và `-- --only=draft,summary --years-range` (2 lượt): CV chỉ có khoảng "3–5 năm" ở định hướng thì hộp thoại so khớp, mục tiêu gợi ý, phương án của `/draft`, chữ của `/summary` và câu ví dụ không nêu một số năm cụ thể.
- [ ] `npm run eval:cv-ai`: đo `/parse` trên 8 CV giả trong `fixtures/` (8 lượt). Ghi lại tỉ lệ đúng làm mốc cho mục 4.

## 4. Đo chất lượng trên CV thật

- [ ] Chỉ bắt đầu bước này **sau** khi đã có key trả phí (mục 1).
- [ ] Gom 20–30 CV thật **đã có sự đồng ý bằng văn bản** của chủ CV. Đồng ý phải ghi rõ mục đích "kiểm thử bóc tách CV bằng AI".
- [ ] **Ẩn danh** trước khi dùng: thay họ tên, email, SĐT, địa chỉ, ngày sinh, ảnh bằng dữ liệu giả, nhưng giữ nguyên bố cục và định dạng.
- [ ] Đặt các file và `<tên>.expected.json` (cùng định dạng với `fixtures/cv-samples/`) trong một thư mục **ngoài repo**, trên máy có mã hóa ổ đĩa, rồi chạy:
      `npm run eval:cv-ai -- --dir=/duong/dan/ngoai/repo`.
      Script từ chối thư mục nằm trong repo.
- [ ] Kết quả in ra terminal có giá trị từng trường, nên **không** dán vào chat, ticket hay kênh chung. Chỉ báo cáo tỉ lệ đúng theo trường.
- [ ] Đặt ngưỡng chấp nhận cùng sản phẩm (ví dụ: email, SĐT, ngày đúng ≥ 95%; tổng ≥ 85%). Trường nào thấp thì sửa prompt (`npm run prompts:lock`, ghi CHANGELOG), chạy lại eval.
- [ ] Xóa bộ CV kiểm thử khi xong, theo cam kết với chủ CV.
- [ ] `/match` với 10–20 **tin tuyển dụng thật** của vnejob (đã đăng công khai, không chứa dữ liệu cá nhân) và một CV giả trong `fixtures/`: kiểm tên vị trí, kỹ năng bắt buộc / nên có, số năm, bằng cấp; mọi yêu cầu về tuổi, giới tính, ngoại hình, hôn nhân phải nằm trong "không dùng để so khớp". Tin nào trích sai thì ghi lại để sửa prompt `match-requirements`.
- [ ] `/translate-cv` với 3–5 CV thật đã ẩn danh ở trên (vi → en và en → vi): đọc lại bản dịch, đếm số ô bị "giữ bản gốc" và lý do.

## 5. Pháp lý và quyền riêng tư

> **Phần này cần bộ phận pháp lý của vnejob xác nhận.** Đội kỹ thuật chỉ chuẩn bị thông tin; không tự quyết thay pháp lý.

- [ ] Duyệt **câu xin đồng ý** trước khi tải CV. Bản demo đang dùng câu tạm trong `apps/web/src/components/cv-ai/parse-cv-dialog.tsx` (`CONSENT_TEXT`):
      "Tôi đồng ý để hệ thống xử lý nội dung CV này nhằm bóc tách thông tin vào trình soạn. File chỉ được đọc trong bộ nhớ, không được lưu lại sau khi xử lý."
- [ ] Cập nhật **chính sách quyền riêng tư** của vnejob. Thông tin kỹ thuật để pháp lý dùng:
  - Nội dung CV được gửi tới nhà cung cấp LLM (tên provider, khu vực xử lý dữ liệu) khi người dùng bấm các nút AI hoặc tải CV lên. Với `/review`, `/match`, `/translate-cv`, CV gửi đi đã bỏ họ tên, email, SĐT, địa chỉ và ảnh; `/match` gửi thêm nội dung tin tuyển dụng người dùng dán vào. `/parse` gửi cả file vì cần bóc tách chính các thông tin đó.
  - File tải lên chỉ xử lý trong bộ nhớ, không lưu.
  - cv-assist chỉ ghi số liệu meta (tính năng, model, token, thời gian, mã lỗi, id người dùng nội bộ), không ghi nội dung CV, email, SĐT.
  - Số liệu meta và phản hồi "Dùng/Bỏ" được giữ `CV_AI_LOG_RETENTION_DAYS` ngày (mặc định 90).
- [ ] Xác nhận **điều khoản dữ liệu của provider ở gói trả phí** (có dùng dữ liệu để huấn luyện không, thời gian provider giữ dữ liệu, có cần ký thỏa thuận xử lý dữ liệu không) và việc chuyển dữ liệu ra nước ngoài theo quy định Việt Nam về bảo vệ dữ liệu cá nhân.
- [ ] Pháp lý chốt thời gian giữ dữ liệu, rồi đặt `CV_AI_LOG_RETENTION_DAYS` theo đó.
- [ ] Pháp lý và sản phẩm xác nhận danh sách yêu cầu **không dùng để so khớp** ở `/match` (hiện là tuổi, giới tính, ngoại hình/chiều cao/cân nặng, tình trạng hôn nhân; `findUnfairRequirements` trong cv-schema) và câu hiển thị "Yêu cầu này không được dùng để so khớp". Cân nhắc có nên nhắc nhà tuyển dụng khi tin chứa các yêu cầu này hay không.

## 6. Vận hành

- [ ] `npm run db:migrate` trên database thật.
- [ ] Lên lịch `npm run db:prune` chạy mỗi ngày (cron hoặc Kubernetes CronJob, xem README mục "Giữ và xóa dữ liệu"). Chạy thử `npm run db:prune -- --dry-run` một lần trước.
- [ ] `NODE_ENV=production` cho api, đặt bằng biến môi trường của server/container (`npm start` của api không tự đặt). Từ v0.1.1 biến này bắt buộc: thiếu thì api không khởi động và báo cách đặt; không bao giờ tự mặc định là `development`. Không chép `.env.example` (có `NODE_ENV=development`) làm cấu hình môi trường thật. Khi là `production`: provider `mock` bị chặn, không in stack của lỗi ra stderr. Web tự chạy `production` khi `next build` / `next start` (cookie có `secure`). Ở mọi môi trường, stack in ra (chỉ khi `development`) đều đã bỏ message của lỗi, vì message có thể chứa dữ liệu người dùng.
- [ ] Giám sát `GET /health` (gửi kèm `x-api-key`): trả 503 khi mất kết nối database.
- [ ] Chốt `CV_AI_DAILY_LIMIT_PER_USER` theo ngân sách (mặc định 30 lượt mỗi người mỗi ngày).
- [ ] Thử một lượt trên môi trường thật với tài khoản nội bộ, rồi kiểm tra log api **không** có nội dung CV, email, SĐT hay khóa.
- [ ] Mở trang thống kê (`GET /admin/cv-ai/stats` hoặc trang quản trị của vnejob) sau ngày đầu: xem tỉ lệ lỗi, tỉ lệ chuyển model dự phòng, p95 và chi phí ước tính.
- [ ] `x-user-id` là **id tài khoản thật** của người dùng đã đăng nhập vnejob, do backend vnejob đặt (không lấy từ cookie hay dữ liệu trình duyệt gửi lên). Hạn mức lượt mỗi ngày tính theo id này, nên người dùng không thể có thêm lượt bằng cách xóa cookie như ở bản demo (REVIEW.md, D1).
- [ ] `x-user-id` của người dùng thật **không** bắt đầu bằng `smoke-`, `eval-`, `e2e-`: thống kê coi các id này là dữ liệu thử nghiệm và mặc định không tính. Tài khoản QA của vnejob nên dùng tiền tố `e2e-` để không làm lệch số liệu.
- [ ] **Khi dữ liệu thật lớn lên** (ví dụ `cv_ai_requests` vài triệu dòng, hoặc trang thống kê hay `db:prune` mất vài giây): thêm index theo thời gian cho `cv_ai_requests`. Chưa thêm sẵn vì dữ liệu còn nhỏ và mỗi index làm việc ghi log chậm thêm một chút. Kiểm trước bằng `EXPLAIN ANALYZE` câu thống kê.
  1. Trong `apps/api/src/db/schema.ts`, thêm vào danh sách index của `cvAiRequests`: `index('cv_ai_requests_created_at_idx').on(t.createdAt)`.
  2. `npm run db:generate -- --name request_created_at_idx`, rồi sửa migration sinh ra thành:
     ```sql
     CREATE INDEX IF NOT EXISTS "cv_ai_requests_created_at_idx" ON "cv_ai_requests" USING btree ("created_at");
     ```
  3. Trên database thật đang có tải, tạo index trước bằng psql để không khóa việc ghi (câu `CONCURRENTLY` không chạy được trong transaction của `db:migrate`), rồi mới chạy `npm run db:migrate` (migration thấy index đã có thì bỏ qua):
     ```sql
     CREATE INDEX CONCURRENTLY IF NOT EXISTS "cv_ai_requests_created_at_idx" ON "cv_ai_requests" USING btree ("created_at");
     ```
  4. Nếu `cv_ai_feedback` cũng lớn, làm tương tự cho `cv_ai_feedback(created_at)`.

## 7. Công tắc tắt nhanh (kill switch)

- [ ] Ghi vào sổ tay trực: đặt **`CV_AI_ENABLED=false`** rồi khởi động lại (hoặc triển khai lại) api. Khi đó:
  - `GET /api/cv-ai/status` trả `aiEnabled: false`, giao diện ẩn hoặc khóa các nút AI;
  - mọi endpoint AI trả `503 AI_DISABLED`, **không** gọi provider, không tốn tiền;
  - phần soạn CV, xem trước, Kiểm tra CV (chạy trên trình duyệt) và lưu CV vẫn hoạt động bình thường.
- [ ] Diễn tập một lần trên môi trường staging và ghi lại thời gian thực tế từ lúc đổi biến tới lúc có hiệu lực.
- [ ] Ghi rõ ai được quyền bật/tắt và khi nào cần tắt: chi phí vượt ngân sách, provider trả nội dung sai hàng loạt, sự cố dữ liệu, hoặc pháp lý yêu cầu.
- [ ] Nếu nghi lộ khóa: thu hồi key của provider trước, sau đó mới đổi `CV_AI_SERVICE_API_KEY` và `CV_ADMIN_KEY`.

## 8. Bản demo `apps/web` (nếu vẫn chạy)

Bản demo chỉ để phát triển và trình diễn. vnejob gắn module vào trang của họ theo [INTEGRATION.md](INTEGRATION.md), không cần chạy `apps/web` ở môi trường thật. Nếu vẫn chạy bản demo ở đâu đó:

- [ ] **Không mở bản demo ra Internet khi dùng key trả phí** (REVIEW.md, D1). BFF của bản demo tạo id người dùng mới cho mọi request không có cookie `cv_demo_uid`, nên xóa cookie là có thêm lượt; ai cũng có thể làm tăng hóa đơn. Chỉ chạy trong mạng nội bộ, sau VPN hoặc sau một lớp đăng nhập. Muốn mở công khai thì phải thêm giới hạn theo IP ở reverse proxy trước.
- [ ] BFF chỉ chặn body lớn theo header `Content-Length` (trên 6 MB). Body gửi kiểu chunked không có header này nên đi qua BFF; api vẫn chặn ở 5 MB (`/parse`) và 256 KB (JSON), nên không cần sửa (REVIEW.md, D7). Nếu đặt bản demo sau reverse proxy, đặt thêm giới hạn kích thước body ở proxy (ví dụ `client_max_body_size 6m` của nginx).
- [ ] Trang `/admin/ai`: đặt `ADMIN_PASSWORD` dài (ít nhất 16 ký tự, sinh ngẫu nhiên). Từ v0.1.1, sai mật khẩu 5 lần trong 15 phút thì khóa đăng nhập 15 phút cho **mọi người** (đếm chung, không theo IP vì IP lấy từ header giả được), kể cả khi nhập đúng. Bộ đếm nằm trong bộ nhớ, khởi động lại web là mất. Trang có CSP cơ bản, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. Đăng xuất chỉ xóa cookie: phiên cũ còn hiệu lực tới khi hết 8 giờ; muốn hủy mọi phiên ngay thì đổi `ADMIN_PASSWORD` rồi khởi động lại web.
