import type { CvExperience, YearsBucket } from '@cv-assist/cv-schema';
import { describe, expect, it } from 'vitest';
import { collectNumberKeys } from '../../src/services/number-guard.js';
import {
  createYearsStreamGuard,
  fixYearsOfExperience,
  formatYears,
  guardYearsAndNumbers,
  joinChainedConjunctions,
  targetExperience,
  yearNumbersIn,
} from '../../src/services/summary-guard.js';

const exact = (years: number): CvExperience => ({ kind: 'years', years, source: 'summary' });
const range = (bucket: YearsBucket): CvExperience => ({ kind: 'range', bucket });

describe('fixYearsOfExperience', () => {
  it('đặt đúng số năm của CV vào "… năm kinh nghiệm / làm việc", kể cả chỗ trống', () => {
    expect(fixYearsOfExperience('Có [X] năm kinh nghiệm React.', exact(3), 'vi')).toEqual({
      text: 'Có 3 năm kinh nghiệm React.',
      fixed: 1,
    });
    expect(fixYearsOfExperience('Có 7+ năm làm việc thực tế.', exact(2.5), 'vi').text).toBe(
      'Có 2,5 năm làm việc thực tế.',
    );
    expect(fixYearsOfExperience('Với [số năm] kinh nghiệm kế toán.', exact(4), 'vi').text).toBe(
      'Với 4 năm kinh nghiệm kế toán.',
    );
    expect(
      fixYearsOfExperience('With [X] years of professional experience.', exact(1), 'en'),
    ).toEqual({
      text: 'With 1 year of professional experience.',
      fixed: 1,
    });
    expect(fixYearsOfExperience('7 years of hands-on work with Excel.', exact(3), 'en').text).toBe(
      '3 years of hands-on work with Excel.',
    );
  });

  it('không đổi khi đã đúng, khi CV chưa rõ số năm, hay khi "năm" không nói về kinh nghiệm', () => {
    expect(fixYearsOfExperience('Có 3 năm kinh nghiệm React.', exact(3), 'vi')).toEqual({
      text: 'Có 3 năm kinh nghiệm React.',
      fixed: 0,
    });
    expect(fixYearsOfExperience('Có [X] năm kinh nghiệm.', null, 'vi').fixed).toBe(0);
    expect(
      fixYearsOfExperience('Dự án kéo dài 2 năm, phục vụ 5 năm liền.', exact(3), 'vi').fixed,
    ).toBe(0);
  });

  it('cụm sau cụm đầu nói về một mảng: số CV có ghi thì giữ, số không có căn cứ thành [X]', () => {
    // CV có "2 năm quản lý nhóm": không biến thành "3 năm kinh nghiệm quản lý" (khẳng định sai)
    const managed = 'Có 3 năm kinh nghiệm React, trong đó 2 năm kinh nghiệm quản lý nhóm.';
    expect(fixYearsOfExperience(managed, exact(3), 'vi', { supported: new Set([2]) })).toEqual({
      text: managed,
      fixed: 0,
    });
    // CV không ghi "7 năm" ở đâu cả: không tự nhận 7 năm, cũng không đổi thành tổng số năm
    expect(
      fixYearsOfExperience(
        'Có 3 năm kinh nghiệm React, trong đó 7 năm làm việc với Vue.',
        exact(3),
        'vi',
      ),
    ).toEqual({ text: 'Có 3 năm kinh nghiệm React, trong đó [X] năm làm việc với Vue.', fixed: 1 });
    // Cụm đầu là số CV có ghi cho một mảng: giữ
    expect(
      fixYearsOfExperience('Có 2 năm kinh nghiệm quản lý.', exact(3), 'vi', {
        supported: new Set([2]),
      }).fixed,
    ).toBe(0);
    // Chỗ trống ở cụm sau: để người dùng tự điền
    expect(
      fixYearsOfExperience(
        'Có 3 năm kinh nghiệm, trong đó [X] năm làm việc với Vue.',
        exact(3),
        'vi',
      ).fixed,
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
    expect(
      fixYearsOfExperience('Có 2 năm kinh nghiệm.', null, 'vi', { supported: new Set([2]) }).fixed,
    ).toBe(0);
  });

  it('CV chỉ có khoảng năm: không chọn số trong khoảng; chỗ trống hay số tự nghĩ ra thành đúng khoảng', () => {
    expect(fixYearsOfExperience('Có 4 năm kinh nghiệm React.', range('3-5'), 'vi')).toEqual({
      text: 'Có 3–5 năm kinh nghiệm React.',
      fixed: 1,
    });
    // Cả cận dưới/cận trên đứng riêng cũng là một số cụ thể người dùng chưa ghi
    expect(fixYearsOfExperience('Với 5 năm kinh nghiệm.', range('3-5'), 'vi').text).toBe(
      'Với 3–5 năm kinh nghiệm.',
    );
    expect(fixYearsOfExperience('Với hơn 3 năm kinh nghiệm.', range('3-5'), 'vi').text).toBe(
      'Với 3–5 năm kinh nghiệm.',
    );
    expect(fixYearsOfExperience('Có [X] năm kinh nghiệm.', range('3-5'), 'vi').text).toBe(
      'Có 3–5 năm kinh nghiệm.',
    );
    expect(fixYearsOfExperience('Với [số năm] kinh nghiệm.', range('6-10'), 'vi').text).toBe(
      'Với 6–10 năm kinh nghiệm.',
    );
    expect(fixYearsOfExperience('Có 2–4 năm kinh nghiệm.', range('3-5'), 'vi').text).toBe(
      'Có 3–5 năm kinh nghiệm.',
    );
    // "Trên 10 năm" lưu là 11: không bao giờ viết "11 năm"
    expect(fixYearsOfExperience('Kỹ sư với 11 năm kinh nghiệm.', range('10+'), 'vi').text).toBe(
      'Kỹ sư với trên 10 năm kinh nghiệm.',
    );
    expect(
      fixYearsOfExperience('Engineer with 11 years of experience.', range('10+'), 'en').text,
    ).toBe('Engineer with more than 10 years of experience.');
  });

  it('khoảng năm viết đúng thì giữ (cách viết khác được viết lại cho thống nhất); cụm sau theo căn cứ', () => {
    for (const text of [
      'Có 3–5 năm kinh nghiệm.',
      'Có 3-5 năm kinh nghiệm.',
      'Có 3 - 5 năm kinh nghiệm.',
      'Có từ 3 đến 5 năm kinh nghiệm.',
    ]) {
      // Chỉ viết lại cho thống nhất, không tính là sửa
      expect(fixYearsOfExperience(text, range('3-5'), 'vi')).toEqual({
        text: 'Có 3–5 năm kinh nghiệm.',
        fixed: 0,
      });
    }
    expect(fixYearsOfExperience('Có hơn 10 năm kinh nghiệm.', range('10+'), 'vi')).toEqual({
      text: 'Có trên 10 năm kinh nghiệm.',
      fixed: 0,
    });
    expect(fixYearsOfExperience('With 10+ years of experience.', range('10+'), 'en')).toEqual({
      text: 'With more than 10 years of experience.',
      fixed: 0,
    });
    expect(fixYearsOfExperience('With 3–5 years of experience.', range('3-5'), 'en').fixed).toBe(0);
    // Cụm sau: số CV có ghi thì giữ, số không có căn cứ thành [X], không đổi thành khoảng
    expect(
      fixYearsOfExperience(
        'Có 3–5 năm kinh nghiệm, trong đó 2 năm kinh nghiệm quản lý và 4 năm làm việc với Vue.',
        range('3-5'),
        'vi',
        { supported: new Set([2]) },
      ).text,
    ).toBe(
      'Có 3–5 năm kinh nghiệm, trong đó 2 năm kinh nghiệm quản lý và [X] năm làm việc với Vue.',
    );
  });

  it('số cụ thể: khoảng do model tự viết thành đúng số của CV', () => {
    expect(fixYearsOfExperience('Có 3–5 năm kinh nghiệm.', exact(4), 'vi').text).toBe(
      'Có 4 năm kinh nghiệm.',
    );
  });

  it('firstIsTotal=false (câu cho một dòng kinh nghiệm): không cụm nào bị đặt thành tổng số năm', () => {
    expect(
      fixYearsOfExperience('Có 4 năm kinh nghiệm quản lý.', range('3-5'), 'vi', {
        firstIsTotal: false,
      }).text,
    ).toBe('Có [X] năm kinh nghiệm quản lý.');
    expect(
      fixYearsOfExperience('Có [X] năm kinh nghiệm quản lý.', exact(3), 'vi', {
        firstIsTotal: false,
      }).fixed,
    ).toBe(0);
  });

  it('formatYears theo ngôn ngữ', () => {
    expect(formatYears(2.5, 'vi')).toBe('2,5');
    expect(formatYears(2.5, 'en')).toBe('2.5');
  });
});

describe('khoảng "dưới 1 năm" (v0.1.1)', () => {
  it('"dưới 1 năm" / "less than 1 year" là đúng khoảng, không thành "dưới [X] năm"', () => {
    expect(fixYearsOfExperience('Có dưới 1 năm kinh nghiệm thực tập.', range('lt1'), 'vi')).toEqual(
      { text: 'Có dưới 1 năm kinh nghiệm thực tập.', fixed: 0 },
    );
    expect(
      fixYearsOfExperience('With less than 1 year of experience.', range('lt1'), 'en'),
    ).toEqual({ text: 'With less than 1 year of experience.', fixed: 0 });
    // Số cụ thể người dùng chưa ghi → đúng khoảng
    expect(fixYearsOfExperience('Có 2 năm kinh nghiệm.', range('lt1'), 'vi')).toEqual({
      text: 'Có dưới 1 năm kinh nghiệm.',
      fixed: 1,
    });
  });
});

describe('targetExperience (/draft)', () => {
  it('nhóm năm ở định hướng luôn là khoảng, không phải số đại diện; chưa có kinh nghiệm thì null', () => {
    expect(targetExperience(3)).toEqual({ kind: 'range', bucket: '3-5' });
    expect(targetExperience(11)).toEqual({ kind: 'range', bucket: '10+' });
    expect(targetExperience(0.5)).toEqual({ kind: 'range', bucket: 'lt1' });
    expect(targetExperience(0)).toBeNull();
    expect(targetExperience(null)).toBeNull();
  });
});

describe('createYearsStreamGuard (/summary theo stream)', () => {
  const TEXTS: Array<[string, CvExperience | null, 'vi' | 'en']> = [
    [
      'Lập trình viên Frontend với hơn 4 năm kinh nghiệm React. Có 2 năm kinh nghiệm quản lý nhóm. Mong muốn đóng góp cho [tên công ty].',
      range('3-5'),
      'vi',
    ],
    ['Kế toán với từ 3 đến 5 năm kinh nghiệm.\nThành thạo MISA.', range('3-5'), 'vi'],
    ['Kỹ sư với [X] năm kinh nghiệm, 11 năm làm việc tại [tên công ty].', range('10+'), 'vi'],
    ['Nhân viên kinh doanh với 7 năm kinh nghiệm B2B. Đạt 120% chỉ tiêu.', exact(2.5), 'vi'],
    ['Sinh viên năm cuối, chưa có kinh nghiệm. Có 1 năm làm việc bán thời gian.', null, 'vi'],
    ['Engineer with more than 4 years of experience in Java. Led 3 projects.', range('3-5'), 'en'],
    ['Không có số năm nào trong câu này cả, chỉ có chữ.', range('3-5'), 'vi'],
  ];

  function run(
    text: string,
    experience: CvExperience | null,
    language: 'vi' | 'en',
    size: number,
    supported?: ReadonlySet<number>,
  ) {
    const guard = createYearsStreamGuard(experience, language, supported ? { supported } : {});
    const sent: string[] = [];
    for (let i = 0; i < text.length; i += size) sent.push(guard.push(text.slice(i, i + size)));
    const end = guard.end();
    sent.push(end.text);
    return { sent, fixed: end.fixed };
  }

  it('ghép các đoạn đã gửi = kết quả sửa cả bài, với mọi cỡ đoạn stream', () => {
    for (const [text, experience, language] of TEXTS) {
      const whole = fixYearsOfExperience(text, experience, language);
      for (const size of [1, 2, 3, 5, 7, 13, 40, text.length]) {
        const { sent, fixed } = run(text, experience, language, size);
        expect(sent.join(''), `${text} / ${size}`).toBe(whole.text);
        expect(fixed).toBe(whole.fixed);
      }
    }
  });

  it('không bao giờ gửi số năm sai rồi mới sửa: "hơn", "4 năm" không lọt ra trước khi câu xong', () => {
    const text = 'Lập trình viên với hơn 4 năm kinh nghiệm React. Mong muốn phát triển.';
    for (const size of [1, 3, 8]) {
      const { sent } = run(text, range('3-5'), 'vi', size);
      expect(sent.join('')).toBe(
        'Lập trình viên với 3–5 năm kinh nghiệm React. Mong muốn phát triển.',
      );
      expect(sent.some((part) => /hơn|4 năm/u.test(part))).toBe(false);
    }
  });

  it('câu không có chữ số được gửi dần (chỉ giữ 3 từ cuối), không đợi hết câu', () => {
    const guard = createYearsStreamGuard(range('3-5'), 'vi');
    expect(guard.push('Lập trình viên ')).toBe('');
    expect(guard.push('Frontend có ')).toBe('Lập trình ');
    expect(guard.push('kinh nghiệm xây dựng ')).toBe('viên Frontend có kinh ');
    expect(guard.end()).toEqual({ text: 'nghiệm xây dựng ', fixed: 0 });
  });

  it('số người dùng tự ghi trong CV thì giữ', () => {
    const text = 'Kỹ sư với 4 năm kinh nghiệm. Có 2 năm kinh nghiệm quản lý.';
    const { sent } = run(text, exact(4), 'vi', 3, new Set([4, 2]));
    expect(sent.join('')).toBe(text);
  });
});

describe('guardYearsAndNumbers', () => {
  it('khoảng của CV không thành [X]–[X], nhưng hai số của khoảng không thành số có căn cứ', () => {
    const result = guardYearsAndNumbers(
      'Lập trình viên với 3–5 năm kinh nghiệm, từng làm 5 dự án và có 4 năm kinh nghiệm React.',
      {
        allowedNumbers: collectNumberKeys(['Xây dựng hệ thống phục vụ 2000 người dùng.']),
        experience: range('3-5'),
        language: 'vi',
      },
    );
    expect(result.text).toBe(
      'Lập trình viên với 3–5 năm kinh nghiệm, từng làm [X] dự án và có [X] năm kinh nghiệm React.',
    );
    expect(result).toMatchObject({ replacedNumbers: 1, fixedYears: 1 });
  });

  it('số cụ thể: giống thứ tự cũ (chặn số rồi đặt số năm)', () => {
    expect(
      guardYearsAndNumbers('Có 7 năm kinh nghiệm, phục vụ 5000 người dùng.', {
        allowedNumbers: collectNumberKeys(['3']),
        experience: exact(3),
        language: 'vi',
      }).text,
    ).toBe('Có 3 năm kinh nghiệm, phục vụ [X] người dùng.');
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
