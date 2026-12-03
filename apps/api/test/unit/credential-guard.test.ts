import { describe, expect, it } from 'vitest';
import {
  findUnsupportedCredentials,
  findUnsupportedWorkplaceTypes,
} from '../../src/services/credential-guard.js';
import { EXPERIENCE_LEVEL } from '../../src/prompts/shared/skills-rules.js';

const DRAFT_INPUT = ['Marketing – Truyền thông', 'Digital Marketing', '2', EXPERIENCE_LEVEL['1-2']];

describe('chặn bằng cấp / trường học tự thêm', () => {
  it('bắt đúng câu của smoke thật: "Cử nhân Marketing" khi chưa có học vấn', () => {
    expect(
      findUnsupportedCredentials(
        'Cử nhân Marketing năng động với 2 năm kinh nghiệm thực hiện các chiến dịch quảng cáo.',
        DRAFT_INPUT,
      ),
    ).toEqual(['bachelor']);
  });

  it.each([
    ['Kỹ sư phần mềm với 3 năm kinh nghiệm.', ['engineer']],
    [
      'Thạc sĩ Quản trị kinh doanh, tốt nghiệp Đại học Kinh tế Quốc dân.',
      ['master', 'university', 'graduate'],
    ],
    ['Marketing professional with a Bachelor of Business and an MBA.', ['bachelor', 'master']],
    ['Holds a PhD from a top university.', ['doctor', 'university']],
    ['Tốt nghiệp loại giỏi, có 2 năm kinh nghiệm.', ['graduate']],
  ])('%s → %j', (output, expected) => {
    expect(findUnsupportedCredentials(output, DRAFT_INPUT)).toEqual(expected);
  });

  it('không báo khi dùng danh từ trung tính hoặc nói về mong muốn', () => {
    for (const ok of [
      'Nhân sự Marketing với 2 năm kinh nghiệm triển khai quảng cáo đa kênh.',
      'Chuyên viên Digital Marketing, mong muốn phát triển lên vị trí trưởng nhóm.',
      'Đào tạo học viên mới về quy trình chăm sóc khách hàng.', // "học viên" ≠ "học viện"
      'Xây dựng hệ thống BSC/KPI cho phòng kinh doanh.', // BSC = Balanced Scorecard
      'Mong muốn đóng góp tại [tên công ty] và theo học [tên trường đại học].', // placeholder
    ]) {
      expect(findUnsupportedCredentials(ok, DRAFT_INPUT)).toEqual([]);
    }
  });

  it('cho phép khi input đã có, kể cả viết bằng ngôn ngữ khác', () => {
    const cvText = 'Education:\n- Cử nhân, Kế toán, Học viện Tài chính';
    expect(
      findUnsupportedCredentials(
        'Cử nhân Kế toán tốt nghiệp Học viện Tài chính, có 3 năm kinh nghiệm.',
        [cvText],
      ),
    ).toEqual([]);
    expect(
      findUnsupportedCredentials('Accounting graduate with a bachelor degree from university.', [
        cvText,
      ]),
    ).toEqual([]);
  });

  it('cấp độ "sinh viên mới tốt nghiệp" cho phép nói "tốt nghiệp" nhưng không cho bằng cụ thể', () => {
    const fresh = ['Kế toán – Kiểm toán', 'Kế toán tổng hợp', '0', EXPERIENCE_LEVEL.none];
    expect(findUnsupportedCredentials('Sinh viên mới tốt nghiệp ngành kế toán.', fresh)).toEqual(
      [],
    );
    expect(findUnsupportedCredentials('Cử nhân Kế toán mới tốt nghiệp.', fresh)).toEqual([
      'bachelor',
    ]);
  });

  it('chuyên môn có sẵn chữ "Kỹ sư" thì không báo', () => {
    expect(
      findUnsupportedCredentials('Kỹ sư cầu đường với 5 năm kinh nghiệm thi công.', [
        'Xây dựng',
        'Kỹ sư cầu đường',
      ]),
    ).toEqual([]);
  });
});

describe('chặn loại nơi làm việc tự thêm', () => {
  it.each([
    ['Từng làm việc tại các agency và doanh nghiệp.', ['agency']],
    [
      'Mong muốn phát triển trong môi trường tập đoàn đa quốc gia.',
      ['corporation', 'multinational'],
    ],
    ['Kinh nghiệm tại startup công nghệ và doanh nghiệp FDI.', ['startup', 'fdi']],
    [
      'Experienced in fast-paced start-ups and multinational corporations.',
      ['corporation', 'startup', 'multinational'],
    ],
  ])('%s → %j', (output, expected) => {
    expect(findUnsupportedWorkplaceTypes(output, DRAFT_INPUT).sort()).toEqual([...expected].sort());
  });

  it('không báo với "doanh nghiệp"/"công ty" trung tính, placeholder, hoặc khi người dùng đã khai', () => {
    for (const ok of [
      'Mong muốn đóng góp cho doanh nghiệp bằng các chiến dịch hiệu quả.',
      'Mong muốn phát triển tại [tên công ty / agency].',
      'Hỗ trợ đội ngũ kinh doanh đạt mục tiêu doanh số.',
    ]) {
      expect(findUnsupportedWorkplaceTypes(ok, DRAFT_INPUT)).toEqual([]);
    }
    expect(
      findUnsupportedWorkplaceTypes('3 năm kinh nghiệm tại agency quảng cáo.', [
        'Account Executive tại Agency ABC',
      ]),
    ).toEqual([]);
  });
});
