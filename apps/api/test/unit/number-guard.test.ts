import { describe, expect, it } from 'vitest';
import {
  collectNumberKeys,
  guardNumbers,
  hasPlaceholder,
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
