import { describe, expect, it } from 'vitest';
import {
  fixYearsOfExperience,
  formatYears,
  joinChainedConjunctions,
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

  it('formatYears theo ngôn ngữ', () => {
    expect(formatYears(2.5, 'vi')).toBe('2,5');
    expect(formatYears(2.5, 'en')).toBe('2.5');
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
