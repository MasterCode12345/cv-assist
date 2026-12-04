import { describe, expect, it } from 'vitest';
import {
  fixYearsOfExperience,
  formatYears,
  joinChainedConjunctions,
  yearNumbersIn,
} from '../../src/services/summary-guard.js';

describe('fixYearsOfExperience', () => {
  it('đặt đúng số năm của CV vào "… năm kinh nghiệm / làm việc", kể cả chỗ trống', () => {
    expect(fixYearsOfExperience('Có [X] năm kinh nghiệm React.', 3, 'vi')).toEqual({
      text: 'Có 3 năm kinh nghiệm React.',
      fixed: 1,
    });
    expect(fixYearsOfExperience('Có 7+ năm làm việc thực tế.', 2.5, 'vi').text).toBe(
      'Có 2,5 năm làm việc thực tế.',
    );
    expect(fixYearsOfExperience('Với [số năm] kinh nghiệm kế toán.', 4, 'vi').text).toBe(
      'Với 4 năm kinh nghiệm kế toán.',
    );
    expect(fixYearsOfExperience('With [X] years of professional experience.', 1, 'en')).toEqual({
      text: 'With 1 year of professional experience.',
      fixed: 1,
    });
    expect(fixYearsOfExperience('7 years of hands-on work with Excel.', 3, 'en').text).toBe(
      '3 years of hands-on work with Excel.',
    );
  });

  it('không đổi khi đã đúng, khi CV chưa rõ số năm, hay khi "năm" không nói về kinh nghiệm', () => {
    expect(fixYearsOfExperience('Có 3 năm kinh nghiệm React.', 3, 'vi')).toEqual({
      text: 'Có 3 năm kinh nghiệm React.',
      fixed: 0,
    });
    expect(fixYearsOfExperience('Có [X] năm kinh nghiệm.', null, 'vi').fixed).toBe(0);
    expect(fixYearsOfExperience('Dự án kéo dài 2 năm, phục vụ 5 năm liền.', 3, 'vi').fixed).toBe(0);
  });

  it('cụm sau cụm đầu nói về một mảng: số CV có ghi thì giữ, số không có căn cứ thành [X]', () => {
    // CV có "2 năm quản lý nhóm": không biến thành "3 năm kinh nghiệm quản lý" (khẳng định sai)
    const managed = 'Có 3 năm kinh nghiệm React, trong đó 2 năm kinh nghiệm quản lý nhóm.';
    expect(fixYearsOfExperience(managed, 3, 'vi', new Set([2]))).toEqual({
      text: managed,
      fixed: 0,
    });
    // CV không ghi "7 năm" ở đâu cả: không tự nhận 7 năm, cũng không đổi thành tổng số năm
    expect(
      fixYearsOfExperience('Có 3 năm kinh nghiệm React, trong đó 7 năm làm việc với Vue.', 3, 'vi'),
    ).toEqual({ text: 'Có 3 năm kinh nghiệm React, trong đó [X] năm làm việc với Vue.', fixed: 1 });
    // Cụm đầu là số CV có ghi cho một mảng: giữ
    expect(fixYearsOfExperience('Có 2 năm kinh nghiệm quản lý.', 3, 'vi', new Set([2])).fixed).toBe(
      0,
    );
    // Chỗ trống ở cụm sau: để người dùng tự điền
    expect(
      fixYearsOfExperience('Có 3 năm kinh nghiệm, trong đó [X] năm làm việc với Vue.', 3, 'vi')
        .fixed,
    ).toBe(0);
  });

  it('CV không rõ số năm: không điền số nào, số không có căn cứ thành [X]', () => {
    expect(fixYearsOfExperience('Có 11 năm kinh nghiệm phát triển web.', null, 'vi')).toEqual({
      text: 'Có [X] năm kinh nghiệm phát triển web.',
      fixed: 1,
    });
    expect(fixYearsOfExperience('With 11 years of experience.', null, 'en').text).toBe(
      'With [X] years of experience.',
    );
    expect(fixYearsOfExperience('Có 2 năm kinh nghiệm.', null, 'vi', new Set([2])).fixed).toBe(0);
  });

  it('formatYears theo ngôn ngữ', () => {
    expect(formatYears(2.5, 'vi')).toBe('2,5');
    expect(formatYears(2.5, 'en')).toBe('2.5');
  });
});

describe('yearNumbersIn', () => {
  it('gom mọi "N năm" / "N years" trong chữ của CV', () => {
    expect([
      ...yearNumbersIn(['Quản lý nhóm 4 người trong 2 năm.', 'Dự án kéo dài 1,5 năm', '3 years']),
    ]).toEqual([2, 1.5, 3]);
    expect(yearNumbersIn(['Nhân viên xuất sắc quý 4/2023', 'năm 2022', '12 tháng']).size).toBe(0);
  });
});

describe('joinChainedConjunctions', () => {
  it('"A và B và C" trong cùng một vế → "A, B và C"', () => {
    expect(joinChainedConjunctions('Thành thạo React và TypeScript và Next.js.', 'vi')).toEqual({
      text: 'Thành thạo React, TypeScript và Next.js.',
      fixed: 1,
    });
    expect(
      joinChainedConjunctions('Skilled in Excel and MISA and Power BI and SQL.', 'en'),
    ).toEqual({ text: 'Skilled in Excel, MISA, Power BI and SQL.', fixed: 2 });
  });

  it('giữ nguyên câu bình thường: một "và" mỗi vế, hai vế cách nhau bởi dấu phẩy, số thập phân', () => {
    const normal =
      'Thành thạo React và TypeScript, có kinh nghiệm tối ưu hiệu năng và viết unit test. Giảm thời gian tải từ 4,2 giây xuống 1,8 giây và mong muốn phát triển.';
    expect(joinChainedConjunctions(normal, 'vi')).toEqual({ text: normal, fixed: 0 });
    // "Next.js" không phải ranh giới vế: vẫn nhận ra chuỗi "và … và …"
    expect(joinChainedConjunctions('Dùng Next.js và React và Git hằng ngày.', 'vi').text).toBe(
      'Dùng Next.js, React và Git hằng ngày.',
    );
    // "and" trong câu tiếng Việt (tên riêng) không bị đụng tới
    expect(joinChainedConjunctions('Research and Development và React và Git.', 'vi').text).toBe(
      'Research and Development, React và Git.',
    );
  });
});
