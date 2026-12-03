import { describe, expect, it } from 'vitest';
import {
  cleanText,
  countJunkCharacters,
  detectLanguage,
  fieldPathToSection,
  getAtPath,
  parseBirthDate,
  parseDateRangeText,
  parseDateText,
  setAtPath,
  splitBullets,
  stripBulletMarker,
  toNameCase,
  unwrapLines,
} from '../src/index.js';

describe('cleanText (lỗi b: ký tự icon, ▯, U+FFFD)', () => {
  it('bỏ ký tự vùng Private Use của icon font (Wingdings, Font Awesome)', () => {
    expect(cleanText(' lethimai@example.com')).toBe('lethimai@example.com');
    expect(cleanText('  0912 345 678')).toBe('0912 345 678');
    // Vùng Private Use bổ sung (SF Symbols…)
    expect(cleanText('\u{100000} Hà Nội')).toBe('Hà Nội');
  });

  it('bỏ "▯", "□", U+FFFD, U+FFFC, ký tự độ rộng 0 và gạch nối mềm', () => {
    expect(cleanText('▯ Google Analytics 4')).toBe('Google Analytics 4');
    expect(cleanText('□ Excel�￼')).toBe('Excel');
    expect(cleanText('Kế​ toán­ viên')).toBe('Kế toán viên');
  });

  it('chuẩn hóa NFC (dấu tổ hợp) và gộp khoảng trắng', () => {
    const decomposed = 'Tiếng Việt';
    expect(cleanText(decomposed)).toBe('Tiếng Việt');
    expect(cleanText('  a \t b   c ')).toBe('a b c');
  });

  it('ô một dòng: xuống dòng thành dấu cách; ô nhiều dòng: giữ dòng, tối đa 1 dòng trống', () => {
    expect(cleanText('Dòng 1\r\nDòng 2')).toBe('Dòng 1 Dòng 2');
    expect(cleanText('A\n\n\n\nB \n', { multiline: true })).toBe('A\n\nB');
  });

  it('đếm ký tự rác', () => {
    expect(countJunkCharacters(' a ▯ b �')).toBe(3);
    expect(countJunkCharacters('Bình thường')).toBe(0);
  });
});

describe('unwrapLines (lỗi c: xuống dòng giữa câu)', () => {
  it('nối dòng bị ngắt giữa câu tiếng Việt, giữ câu đã kết thúc', () => {
    const broken =
      'Chuyên viên Digital Marketing với hơn 3 năm kinh nghiệm triển khai quảng cáo\nđa kênh cho ngành hàng mỹ phẩm và tiêu dùng nhanh. Mong muốn phát triển lên\nvị trí trưởng nhóm performance marketing trong 2 năm tới.';
    expect(unwrapLines(broken, 'vi')).toBe(
      'Chuyên viên Digital Marketing với hơn 3 năm kinh nghiệm triển khai quảng cáo đa kênh cho ngành hàng mỹ phẩm và tiêu dùng nhanh. Mong muốn phát triển lên vị trí trưởng nhóm performance marketing trong 2 năm tới.',
    );
  });

  it('nối khi dòng trước kết thúc bằng dấu phẩy, kể cả dòng sau viết hoa', () => {
    expect(unwrapLines('Thành thạo lập báo cáo tài chính,\nKê khai thuế.', 'vi')).toBe(
      'Thành thạo lập báo cáo tài chính, Kê khai thuế.',
    );
  });

  it('không nối khi câu đã kết thúc, khi dòng sau là gạch đầu dòng, hoặc giữa hai đoạn', () => {
    expect(unwrapLines('Câu một.\nCâu hai.', 'vi')).toBe('Câu một.\nCâu hai.');
    expect(unwrapLines('Nhiệm vụ:\n- lập báo cáo\n- kê khai thuế', 'vi')).toBe(
      'Nhiệm vụ:\n- lập báo cáo\n- kê khai thuế',
    );
    expect(unwrapLines('Đoạn một\n\nđoạn hai', 'vi')).toBe('Đoạn một\n\nđoạn hai');
  });

  it('CV tiếng Anh: nối từ bị ngắt bằng gạch nối, giữ gạch nối của từ ghép', () => {
    const broken =
      'Front-end developer building re-\nsponsive web apps for inter-\nnationalization-heavy products with back-\nend engineers and e-\ncommerce teams.';
    expect(unwrapLines(broken, 'en')).toBe(
      'Front-end developer building responsive web apps for internationalization-heavy products with back-end engineers and e-commerce teams.',
    );
  });

  it('CV tiếng Việt: không đụng tới gạch nối', () => {
    expect(unwrapLines('Kế toán -\nkiểm toán', 'vi')).toBe('Kế toán - kiểm toán');
  });
});

describe('splitBullets / stripBulletMarker', () => {
  it('tách theo ký hiệu đầu dòng, nối dòng ngắt trong từng gạch, bỏ ký hiệu và icon', () => {
    expect(
      splitBullets(
        ' Quản lý ngân sách quảng cáo khoảng 150 triệu đồng mỗi\ntháng.\n➢ Ra mắt dòng sản phẩm mới.\n• Viết bài\nchuẩn SEO.',
        'vi',
      ),
    ).toEqual([
      'Quản lý ngân sách quảng cáo khoảng 150 triệu đồng mỗi tháng.',
      'Ra mắt dòng sản phẩm mới.',
      'Viết bài chuẩn SEO.',
    ]);
  });

  it('tách ký hiệu giữa dòng; giữ gạch nối bình thường trong câu', () => {
    expect(splitBullets('Lập báo cáo • Kê khai thuế • Đối chiếu công nợ', 'vi')).toEqual([
      'Lập báo cáo',
      'Kê khai thuế',
      'Đối chiếu công nợ',
    ]);
    expect(splitBullets('Phân tích A/B - test cho đội marketing', 'vi')).toEqual([
      'Phân tích A/B - test cho đội marketing',
    ]);
  });

  it('bỏ số thứ tự đầu dòng', () => {
    expect(stripBulletMarker('1. Lập báo cáo')).toBe('Lập báo cáo');
    expect(stripBulletMarker('2) Kê khai thuế')).toBe('Kê khai thuế');
    expect(stripBulletMarker('2021 doanh thu tăng')).toBe('2021 doanh thu tăng');
  });
});

describe('parseDateText', () => {
  it.each([
    ['Tháng 3/2021', '2021-03'],
    ['tháng 03 năm 2021', '2021-03'],
    ['T3/2022', '2022-03'],
    ['T.12-2019', '2019-12'],
    ['03/2021', '2021-03'],
    ['3-2021', '2021-03'],
    ['3.2021', '2021-03'],
    ['2018.07', '2018-07'],
    ['2021-3', '2021-03'],
    ['Mar 2021', '2021-03'],
    ['March 2021', '2021-03'],
    ['Sept. 2020', '2020-09'],
    ['June 2019', '2019-06'],
    ['2016', '2016'],
    ['năm 2016', '2016'],
    ['14/02/2021', '2021-02-14'],
  ])('"%s" → %s', (raw, value) => {
    expect(parseDateText(raw)).toEqual({ value, isCurrent: false });
  });

  it.each(['Hiện tại', 'hiện nay', 'Nay', 'đến nay', 'Present', 'now', 'Currently'])(
    '"%s" → đang làm',
    (raw) => {
      expect(parseDateText(raw)).toEqual({ value: '', isCurrent: true });
    },
  );

  it('chuỗi rỗng là trống; chuỗi không đọc được trả null', () => {
    expect(parseDateText('  ')).toEqual({ value: '', isCurrent: false });
    expect(parseDateText('Quý 3')).toBeNull();
    expect(parseDateText('13/2021')).toBeNull();
    expect(parseDateText('1850')).toBeNull();
  });

  it('parseDateRangeText đọc khoảng thời gian viết chung một chuỗi', () => {
    expect(parseDateRangeText('T3/2022 – Hiện tại')).toEqual({
      startDate: '2022-03',
      endDate: '',
      isCurrent: true,
    });
    expect(parseDateRangeText('2016 - 2020')).toEqual({
      startDate: '2016',
      endDate: '2020',
      isCurrent: false,
    });
    expect(parseDateRangeText('2016-2020')?.endDate).toBe('2020');
    expect(parseDateRangeText('06/2020 to 02/2022')?.startDate).toBe('2020-06');
    expect(parseDateRangeText('03/2021')).toBeNull();
  });

  it('parseBirthDate chỉ nhận ngày đầy đủ (DD/MM/YYYY kiểu Việt Nam)', () => {
    expect(parseBirthDate('14/02/1998')).toBe('1998-02-14');
    expect(parseBirthDate('05.11.1995')).toBe('1995-11-05');
    expect(parseBirthDate('1996-07-20')).toBe('1996-07-20');
    expect(parseBirthDate('12/25/1998')).toBe('1998-12-25');
    expect(parseBirthDate('14 Feb 1998')).toBe('1998-02-14');
    expect(parseBirthDate('Feb 14, 1998')).toBe('1998-02-14');
    expect(parseBirthDate('02/1998')).toBeNull();
    expect(parseBirthDate('31/02/1998')).toBeNull();
  });
});

describe('detectLanguage', () => {
  it('nhận ra tiếng Việt (có dấu và không dấu) và tiếng Anh', () => {
    expect(
      detectLanguage(
        'Kế toán tổng hợp có 4 năm kinh nghiệm trong doanh nghiệp sản xuất, thành thạo lập báo cáo.',
      ),
    ).toBe('vi');
    expect(
      detectLanguage(
        'Toi co 3 nam kinh nghiem lam ke toan tong hop tai cong ty san xuat va thuong mai',
      ),
    ).toBe('vi');
    expect(
      detectLanguage(
        'Phạm Minh Châu. Data analyst with 3 years of experience in retail and e-commerce analytics, skilled in SQL and Python.',
      ),
    ).toBe('en');
  });

  it('quá ít chữ thì không kết luận', () => {
    expect(detectLanguage('Lê Thị Mai')).toBeNull();
  });
});

describe('toNameCase', () => {
  it('đổi họ tên viết HOA toàn bộ thành viết hoa chữ đầu', () => {
    expect(toNameCase('LÊ THỊ MAI', 'vi')).toBe('Lê Thị Mai');
    expect(toNameCase('ĐỖ THU HÀ', 'vi')).toBe('Đỗ Thu Hà');
    expect(toNameCase('VO THANH TUNG', 'en')).toBe('Vo Thanh Tung');
  });

  it('giữ nguyên tên đã có chữ thường', () => {
    expect(toNameCase('Nguyễn Văn A', 'vi')).toBe('Nguyễn Văn A');
    expect(toNameCase('McDonald Tran', 'en')).toBe('McDonald Tran');
  });
});

describe('đường dẫn trường', () => {
  it('fieldPathToSection trả đúng tab của trình soạn', () => {
    expect(fieldPathToSection('basics.location.address')).toBe('personal');
    expect(fieldPathToSection('basics.summary')).toBe('personal');
    expect(fieldPathToSection('work.1.highlights.2')).toBe('experience');
    expect(fieldPathToSection('languages.0.certificate')).toBe('skills');
    expect(fieldPathToSection('interests.0.name')).toBe('interests');
    expect(fieldPathToSection('không-có')).toBe('personal');
  });

  it('getAtPath / setAtPath đọc và ghi theo chỉ số, không sửa object gốc', () => {
    const cv = { basics: { location: { address: '' } }, work: [{ name: 'A' }, { name: 'B' }] };
    expect(getAtPath(cv, 'work.1.name')).toBe('B');
    expect(getAtPath(cv, 'work.5.name')).toBeUndefined();
    const next = setAtPath(cv, 'basics.location.address', 'Hà Nội');
    expect(next.basics.location.address).toBe('Hà Nội');
    expect(cv.basics.location.address).toBe('');
    expect(setAtPath(cv, 'work.1.name', 'C').work.map((w) => w.name)).toEqual(['A', 'C']);
    // Đường dẫn không tồn tại: giữ nguyên
    expect(setAtPath(cv, 'work.9.name', 'X')).toEqual(cv);
  });
});
