import { describe, expect, it } from 'vitest';
import {
  collectApproximateNumbers,
  collectNumberKeys,
  guardNumbers,
  hasPlaceholder,
  keepApproximations,
  numberKeys,
} from '../../src/services/number-guard.js';

const guard = (output: string, ...inputs: string[]) =>
  guardNumbers(output, collectNumberKeys(inputs));

describe('lớp chặn số liệu bịa', () => {
  it('giữ con số có trong input, thay số mới bằng placeholder', () => {
    const input =
      'Tối ưu thời gian tải trang từ 4,2 giây xuống 1,8 giây, hướng dẫn 2 thực tập sinh.';
    expect(guard('Giảm thời gian tải trang từ 4,2 giây xuống 1,8 giây (giảm 57%).', input)).toEqual(
      {
        text: 'Giảm thời gian tải trang từ 4,2 giây xuống 1,8 giây (giảm [X%]).',
        replaced: 1,
      },
    );
    expect(
      guard('Hướng dẫn 2 thực tập sinh, phục vụ 1.200 khách hàng mỗi tháng.', input).text,
    ).toBe('Hướng dẫn 2 thực tập sinh, phục vụ [X] khách hàng mỗi tháng.');
  });

  it('nhận ra cùng một số viết theo kiểu khác nhau', () => {
    expect(guard('Load time down to 4.2 seconds', 'giảm còn 4,2 giây').replaced).toBe(0);
    expect(guard('Quản lý ngân sách 1,500 triệu', 'ngân sách 1.500 triệu').replaced).toBe(0);
    expect(guard('Tăng 20 % doanh số', 'tăng 20% doanh số').replaced).toBe(0);
    expect(numberKeys('4,2')).toEqual(['42', '4.2']);
    expect(numberKeys('007')).toEqual(['7']);
  });

  it('phần trăm mới thành [X%], số mới khác thành [X]', () => {
    expect(guard('Tăng doanh thu 35% và mở 3 chi nhánh', 'Tăng doanh thu').text).toBe(
      'Tăng doanh thu [X%] và mở [X] chi nhánh',
    );
  });

  it('không đụng vào tên riêng có số và placeholder sẵn có', () => {
    expect(
      guard('Phát triển giao diện HTML5 cho khách hàng B2B quý Q4', 'Làm frontend').replaced,
    ).toBe(0);
    expect(guard('Tăng [X%] doanh số, phục vụ [500 khách hàng]', 'bán hàng')).toEqual({
      text: 'Tăng [X%] doanh số, phục vụ [500 khách hàng]',
      replaced: 0,
    });
  });

  it('ngoặc chỉ chứa một con số: số có trong input thì bỏ ngoặc, số mới thì thành placeholder', () => {
    // Smoke thật /draft (2026-12-03): model viết "[2] năm kinh nghiệm" dù 2 năm là dữ liệu người dùng đã cho
    expect(guard('Nhân sự Digital Marketing với [2] năm kinh nghiệm', '2')).toEqual({
      text: 'Nhân sự Digital Marketing với 2 năm kinh nghiệm',
      replaced: 0,
    });
    expect(guard('Tăng [ 20% ] doanh số', 'tăng 20% doanh số').text).toBe('Tăng 20% doanh số');
    expect(guard('Quản lý [5] người, tăng [15%]', 'quản lý nhóm')).toEqual({
      text: 'Quản lý [X] người, tăng [X%]',
      replaced: 2,
    });
    expect(guard('Đạt [số khách hàng] khách, [X%]', '').replaced).toBe(0);
  });

  it('năm không có trong input cũng bị thay (model không được tự thêm mốc thời gian)', () => {
    expect(guard('Hoàn thành dự án năm 2023', 'Hoàn thành dự án').text).toBe(
      'Hoàn thành dự án năm [X]',
    );
    expect(guard('Hoàn thành dự án năm 2023', 'Dự án 2023').replaced).toBe(0);
  });

  it('hasPlaceholder', () => {
    expect(hasPlaceholder('Tăng [X%] doanh số')).toBe(true);
    expect(hasPlaceholder('Tăng doanh số')).toBe(false);
    expect(hasPlaceholder('mảng []')).toBe(false);
  });
});

describe('giữ từ ước lượng', () => {
  const keep = (output: string, input: string, language: 'vi' | 'en' = 'vi') =>
    keepApproximations(output, collectApproximateNumbers([input]), language);

  it('input "khoảng 50 triệu", kết quả "50 triệu" → thêm lại "khoảng"', () => {
    const input = 'Chạy quảng cáo cho 3 dòng sản phẩm, ngân sách khoảng 50 triệu mỗi tháng.';
    expect(
      keep('Quản lý ngân sách quảng cáo 50 triệu đồng mỗi tháng cho 3 dòng sản phẩm.', input),
    ).toEqual({
      text: 'Quản lý ngân sách quảng cáo khoảng 50 triệu đồng mỗi tháng cho 3 dòng sản phẩm.',
      restored: 1,
    });
  });

  it('kết quả đã giữ từ ước lượng (kể cả "~" hay từ khác) → không đổi', () => {
    const input = 'ngân sách khoảng 50 triệu mỗi tháng';
    for (const ok of [
      'ngân sách khoảng 50 triệu',
      'ngân sách ~50 triệu',
      'ngân sách gần 50 triệu',
    ]) {
      expect(keep(ok, input)).toEqual({ text: ok, restored: 0 });
    }
  });

  it('khác ngôn ngữ đầu ra → dùng "~"', () => {
    expect(
      keep('Managed a monthly budget of 50 million VND.', 'ngân sách khoảng 50 triệu', 'en').text,
    ).toBe('Managed a monthly budget of ~50 million VND.');
    expect(keep('Phục vụ 200 khách mỗi ngày.', 'served about 200 guests a day').text).toBe(
      'Phục vụ ~200 khách mỗi ngày.',
    );
  });

  it('không đụng vào số chính xác, số vừa ước lượng vừa chính xác, và các từ dễ nhầm', () => {
    expect(keep('Hướng dẫn 2 thực tập sinh.', 'Hướng dẫn 2 thực tập sinh.').restored).toBe(0);
    expect(
      keep('Quản lý 50 khách hàng.', 'khoảng 50 khách hàng, trong đó 50 khách hàng lớn').restored,
    ).toBe(0);
    expect(
      keep('Rút ngắn 30% thời gian xử lý.', 'Xử lý nhanh hơn 30% so với trước.').restored,
    ).toBe(0);
    expect(keep('Quảng cáo cho 3 nền tảng.', 'Chạy quảng cáo trên 3 nền tảng.').restored).toBe(0);
    expect(keep('Tăng [X%] doanh số', 'tăng khoảng 20% doanh số').restored).toBe(0);
  });

  it('phần trăm và nhiều chỗ trong cùng câu', () => {
    expect(
      keep(
        'Tăng 20% doanh số và tiết kiệm 5 triệu chi phí.',
        'doanh số tăng khoảng 20%, tiết kiệm tầm 5 triệu',
      ).text,
    ).toBe('Tăng khoảng 20% doanh số và tiết kiệm tầm 5 triệu chi phí.');
  });
});
