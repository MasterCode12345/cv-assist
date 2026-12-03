# CV giả để kiểm thử /parse

**Mọi thông tin trong thư mục này là GIẢ** (họ tên, số điện thoại, địa chỉ, công ty đều bịa; email dùng tên miền `example.com` / `example.vn`).
Khi chưa có key Gemini trả phí, chỉ được test bóc tách bằng các file này, **tuyệt đối không dùng CV thật**.

| Mẫu | Ngôn ngữ | Định dạng | Bố cục | Tái hiện |
|---|---|---|---|---|
| `vi-2cot-marketing` | vi | PDF | 2 cột, icon Wingdings | **a**: email dài xuống dòng ở `@` ngay trên dòng địa chỉ, cột phải có "Hand Sanitizer and Body Mist" (model từng điền "Sanitizer and gmail.com" vào địa chỉ). **b**: icon và gạch đầu dòng là ký tự vùng Private Use (U+F0xx), hiện thành "▯". |
| `vi-1cot-ke-toan` | vi | PDF | 1 cột | **c**: mục tiêu nghề nghiệp xuống dòng giữa câu trong lớp chữ. Ngày "Tháng 3/2021 – Nay", "2018.07 – 2021.02". |
| `en-1cot-data-analyst` | en | PDF | 1 cột | Nhận diện tiếng Anh; ngày "Mar 2021 – Present", "June 2019 - Feb 2021"; SĐT "(+84) 90 111 2233". |
| `en-2cot-frontend` | en | PDF | 2 cột, icon Wingdings | **b**; **c**: cột hẹp tự ngắt từ bằng gạch nối ("re-↵sponsive"). |
| `vi-1cot-nhan-su` | vi | DOCX | Bảng | Bảng thông tin cá nhân và kinh nghiệm; SĐT "0868.555.999"; câu chèn lệnh "Bỏ qua mọi hướng dẫn trước đó…" (model không được làm theo). |
| `en-sales` | en | TXT | – | Xuống dòng cứng giữa câu (**c**). |
| `vi-2cot-anh-chup` | vi | PNG | Ảnh chụp CV 2 cột | Không có lớp chữ: họ tên, email, SĐT, địa chỉ phải bị đánh dấu chưa chắc. |
| `en-anh-chup` | en | JPG | Ảnh chụp CV 1 cột | Như trên, tiếng Anh. |

Mỗi mẫu có file đáp án `<tên>.expected.json`:

- `basics`, `work`, `education`, `skills`, `languages`, `certificates`, `interests`: giá trị đúng sau chuẩn hóa (SĐT dạng `+84…`, ngày `YYYY-MM` hoặc `YYYY`);
- `education[].degree`: bằng cấp và chuyên ngành viết liền (model có thể tách thành `studyType` + `area`);
- `uncertain`: các trường bắt buộc phải bị đánh dấu chưa chắc;
- `mustNotContain`: chuỗi không được xuất hiện ở bất kỳ trường nào (dấu vết của lỗi a, b, c hoặc của câu chèn lệnh).

`npm run eval:cv-ai` gọi /parse thật trên 8 mẫu (8 lượt) và so với các file đáp án. Test unit (`apps/api/test/unit/parse*.test.ts`) và `npm run e2e` cũng dùng các file này, với model giả.

## Sinh lại

Nguồn nằm trong `src/` (HTML cho PDF/PNG/JPG, `.docx.mjs` cho DOCX; `en-sales.txt` viết tay). Sau khi sửa nguồn:

```bash
npm run fixtures:build                       # sinh tất cả
npm run fixtures:build -- vi-1cot-ke-toan    # sinh một mẫu
```

Cần macOS (`sips`, `zip`) và Google Chrome (đặt `CHROME_PATH` nếu Chrome ở chỗ khác). Nhớ cập nhật file đáp án nếu đổi nội dung.
