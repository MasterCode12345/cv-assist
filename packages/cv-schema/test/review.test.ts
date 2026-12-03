import { describe, expect, it } from 'vitest';
import {
  REVIEW_CHECK_IDS,
  REVIEW_WEIGHTS,
  classifyBulletStart,
  clearTextLanguage,
  countSentences,
  createEmptyCv,
  createListItem,
  describeFieldPath,
  estimatePages,
  fieldPathToSection,
  reviewCv,
  reviewFirstSteps,
  reviewGain,
  type Cv,
  type ReviewCheckId,
} from '../src/index.js';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '../src/samples.js';

const NOW = new Date('2026-12-03T10:00:00+07:00');

/** CV giả đạt mọi mục kiểm tra. */
function goodCv(): Cv {
  const cv = createEmptyCv({ language: 'vi' });
  cv.basics.name = 'Nguyễn Văn An';
  cv.basics.label = 'Kế toán tổng hợp';
  cv.basics.email = 'an.nguyen@example.com';
  cv.basics.phone = '0912 345 678';
  cv.basics.summary =
    'Kế toán tổng hợp có 4 năm kinh nghiệm trong doanh nghiệp sản xuất, thành thạo MISA và Excel. Quen lập báo cáo tài chính, quyết toán thuế và làm việc với kiểm toán độc lập. Mong muốn phát triển lên vị trí kế toán trưởng trong 3 năm tới.';
  cv.work = [
    createListItem('work', {
      name: 'Công ty TNHH Thanh Lam',
      position: 'Kế toán tổng hợp',
      startDate: '2022-03',
      isCurrent: true,
      highlights: [
        'Lập báo cáo tài chính quý và năm cho 3 pháp nhân, nộp đúng hạn 100%.',
        'Rút ngắn thời gian khóa sổ cuối tháng từ 7 xuống 4 ngày nhờ chuẩn hóa mẫu đối chiếu.',
        'Phối hợp với kiểm toán độc lập trong đợt kiểm toán năm.',
      ],
    }),
    createListItem('work', {
      name: 'Công ty CP Minh Phát',
      position: 'Kế toán viên',
      startDate: '2020-07',
      endDate: '2022-02',
      highlights: [
        'Hạch toán khoảng 400 chứng từ mỗi tháng trên MISA.',
        'Đối chiếu công nợ với 50 nhà cung cấp mỗi quý.',
      ],
    }),
  ];
  cv.education = [
    createListItem('education', {
      institution: 'Đại học Kinh tế Quốc dân',
      area: 'Kế toán',
      studyType: 'Cử nhân',
      startDate: '2016-09',
      endDate: '2020-06',
    }),
  ];
  cv.skills = ['MISA', 'Excel nâng cao', 'Kê khai thuế', 'Báo cáo tài chính', 'Làm việc nhóm'].map(
    (name) => createListItem('skills', { name }),
  );
  return cv;
}

const check = (cv: Cv, id: ReviewCheckId) =>
  reviewCv(cv, { now: NOW }).checks.find((c) => c.id === id)!;

describe('bộ chấm điểm: trọng số', () => {
  it('mỗi mục có trọng số, tổng đúng 100; điểm = trọng số đạt / trọng số đang áp dụng', () => {
    expect(Object.keys(REVIEW_WEIGHTS).sort()).toEqual([...REVIEW_CHECK_IDS].sort());
    expect(Object.values(REVIEW_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
    const result = reviewCv(goodCv(), { now: NOW });
    expect(result.checks.filter((c) => !c.passed).map((c) => c.id)).toEqual([]);
    expect(result.checks.every((c) => c.applicable)).toBe(true);
    expect(result.score).toBe(100);
    expect(result.ready).toBe(true);

    // Không có mục tiêu: trừ ở "Có mục tiêu nghề nghiệp"; "độ dài mục tiêu" không áp dụng
    const cv = goodCv();
    cv.basics.summary = '';
    const partial = reviewCv(cv, { now: NOW });
    expect(partial.checks.filter((c) => !c.passed && c.applicable).map((c) => c.id)).toEqual([
      'sections.summary',
    ]);
    expect(partial.checks.filter((c) => !c.applicable).map((c) => c.id)).toEqual([
      'summary.length',
    ]);
    // 94 điểm áp dụng, đạt 88 → 94/100
    expect(partial.score).toBe(Math.round((88 / 94) * 100));
    expect(reviewGain(partial, 'sections.summary')).toBe(100 - partial.score);
    expect(reviewGain(partial, 'summary.length')).toBe(0);
  });

  it('mục không áp dụng luôn có passed = false, không có issue; issueCount = số chỗ thật', () => {
    const result = reviewCv(createEmptyCv(), { now: NOW });
    for (const c of result.checks.filter((c) => !c.applicable)) {
      expect(c.passed).toBe(false);
      expect(c.issues).toEqual([]);
      expect(c.issueCount).toBe(0);
    }
    const cv = goodCv();
    cv.work[0]!.highlights = Array.from({ length: 12 }, (_, i) => `Phụ trách việc số ${i} [X].`);
    const placeholders = check(cv, 'text.placeholders');
    expect(placeholders.issueCount).toBe(12);
    // 8 chỗ + một dòng "Và 4 chỗ khác tương tự."
    expect(placeholders.issues).toHaveLength(9);
  });
});

describe('CV trống / mới tạo', () => {
  it('CV trống: 0 điểm, chưa sẵn sàng; chỉ các mục chính đang áp dụng', () => {
    const result = reviewCv(createEmptyCv(), { now: NOW });
    expect(result.score).toBe(0);
    expect(result.ready).toBe(false);
    expect(result.checks.every((c) => !c.passed)).toBe(true);
    expect(result.checks.filter((c) => c.applicable).map((c) => c.id)).toEqual([
      'sections.name',
      'sections.contact',
      'sections.summary',
      'sections.experience',
      'sections.education',
      'sections.skills',
    ]);
  });

  it('việc nên làm trước: 3–5 việc theo thứ tự mục chính, mỗi việc trỏ tới một ô', () => {
    const steps = reviewFirstSteps(reviewCv(createEmptyCv(), { now: NOW }));
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(5);
    expect(steps.map((s) => s.field)).toEqual([
      'basics.name',
      'basics.email',
      'basics.summary',
      'work',
      'education',
    ]);
    expect(steps.every((s) => s.message.length > 0)).toBe(true);

    const cv = createEmptyCv();
    cv.basics.name = 'Nguyễn Văn An';
    const named = reviewCv(cv, { now: NOW });
    expect(named.ready).toBe(true);
    expect(reviewFirstSteps(named, 3).map((s) => s.field)).toEqual([
      'basics.email',
      'basics.summary',
      'work',
    ]);
  });

  it('có tên và một kỹ năng: không trượt các mục phụ thuộc nội dung (chưa có gì để kiểm)', () => {
    const cv = createEmptyCv();
    cv.basics.name = 'Nguyễn Văn An';
    cv.skills = [createListItem('skills', { name: 'Excel' })];
    const result = reviewCv(cv, { now: NOW });
    const notApplicable = result.checks.filter((c) => !c.applicable).map((c) => c.id);
    for (const id of [
      'contact.valid',
      'summary.length',
      'bullets.actionVerb',
      'bullets.metrics',
      'bullets.length',
      'dates.consistent',
      'text.placeholders',
      'text.clean',
      'text.language',
      'length.total',
    ] as const) {
      expect(notApplicable).toContain(id);
    }
    // Chỉ đạt họ tên (6) trên 36 điểm của nhóm mục chính (1 kỹ năng chưa đủ 5)
    expect(result.score).toBe(Math.round((6 / 36) * 100));
    expect(result.ready).toBe(true);
  });

  it('chưa đủ nội dung nhưng đã có chữ mẫu: mục chữ mẫu vẫn áp dụng và trượt', () => {
    const cv = createEmptyCv();
    cv.basics.name = '[Họ tên]';
    expect(check(cv, 'text.placeholders')).toMatchObject({ applicable: true, passed: false });
  });
});

describe('liên hệ', () => {
  it('chưa có email lẫn SĐT: chỉ trừ 6 điểm ở mục thiếu liên hệ, "liên hệ hợp lệ" không áp dụng', () => {
    const cv = goodCv();
    cv.basics.email = '';
    cv.basics.phone = '';
    const result = reviewCv(cv, { now: NOW });
    expect(result.checks.find((c) => c.id === 'sections.contact')).toMatchObject({
      applicable: true,
      passed: false,
    });
    expect(result.checks.find((c) => c.id === 'contact.valid')).toMatchObject({
      applicable: false,
      passed: false,
      issues: [],
    });
    // 94 điểm áp dụng (bỏ contact.valid 6), đạt 88 (thiếu sections.contact 6)
    expect(result.score).toBe(Math.round((88 / 94) * 100));
    expect(result.score).toBeGreaterThan(100 - 12);
  });

  it('có liên hệ nhưng sai: "liên hệ hợp lệ" áp dụng và trượt', () => {
    const cv = goodCv();
    cv.basics.email = 'an.nguyen@';
    expect(check(cv, 'contact.valid')).toMatchObject({ applicable: true, passed: false });
  });

  it('không dùng tuổi, ngày sinh, giới tính hay ảnh để chấm', () => {
    const base = reviewCv(goodCv(), { now: NOW });
    for (const change of [
      (cv: Cv) => (cv.basics.dateOfBirth = '1960-01-01'),
      (cv: Cv) => (cv.basics.dateOfBirth = '2008-01-01'),
      (cv: Cv) => (cv.basics.gender = 'female'),
      (cv: Cv) => (cv.basics.gender = 'male'),
      (cv: Cv) => (cv.basics.image = 'data:image/png;base64,AAAA'),
    ]) {
      const cv = goodCv();
      change(cv);
      expect(reviewCv(cv, { now: NOW })).toEqual(base);
    }
  });

  it('mọi việc cần sửa có đường dẫn trường hợp lệ (trỏ đúng tab), trừ độ dài cả CV', () => {
    const cv = createEmptyCv();
    for (const c of reviewCv(cv, { now: NOW }).checks) {
      for (const issue of c.issues) {
        if (c.id === 'length.total') expect(issue.field).toBeUndefined();
        else expect(issue.field).toBeTruthy();
      }
    }
    expect(fieldPathToSection('work')).toBe('experience');
    expect(fieldPathToSection('skills')).toBe('skills');
    expect(fieldPathToSection('basics.summary')).toBe('personal');
  });

  it('CV mẫu vi/en chỉ trừ điểm vì còn placeholder', () => {
    for (const sample of [SAMPLE_CV_VI, SAMPLE_CV_EN]) {
      const failed = reviewCv(sample, { now: NOW }).checks.filter((c) => !c.passed);
      expect(failed.map((c) => c.id)).toEqual(['text.placeholders']);
    }
  });
});

describe('đủ các mục chính', () => {
  it('họ tên, liên hệ, mục tiêu, học vấn', () => {
    const cv = goodCv();
    cv.basics.name = ' ';
    cv.basics.email = '';
    cv.basics.phone = '';
    cv.education = [];
    expect(check(cv, 'sections.name')).toMatchObject({
      passed: false,
      issues: [{ field: 'basics.name' }],
    });
    expect(check(cv, 'sections.contact').issues[0]?.field).toBe('basics.email');
    expect(check(cv, 'sections.education').issues[0]?.field).toBe('education');
    cv.basics.phone = '0912345678';
    expect(check(cv, 'sections.contact').passed).toBe(true);
  });

  it('kinh nghiệm HOẶC dự án; chưa có kinh nghiệm thì nhận cả hoạt động', () => {
    const cv = goodCv();
    cv.work = [];
    expect(check(cv, 'sections.experience')).toMatchObject({
      passed: false,
      issues: [{ field: 'work' }],
    });
    cv.projects = [createListItem('projects', { name: 'Website bán hàng' })];
    expect(check(cv, 'sections.experience').passed).toBe(true);
    cv.projects = [];
    cv.activities = [
      createListItem('activities', { organization: 'CLB Kế toán', position: 'Trưởng ban' }),
    ];
    expect(check(cv, 'sections.experience').passed).toBe(false);
    cv.target.yearsOfExperience = 0;
    expect(check(cv, 'sections.experience').passed).toBe(true);
    // Mục vừa bấm "Thêm" mà chưa gõ gì không được tính
    cv.target.yearsOfExperience = 3;
    cv.work = [createListItem('work')];
    expect(check(cv, 'sections.experience').passed).toBe(false);
  });

  it(`ít nhất 5 kỹ năng`, () => {
    const cv = goodCv();
    cv.skills = cv.skills.slice(0, 3);
    expect(check(cv, 'sections.skills')).toMatchObject({ passed: false, detail: '3/5 kỹ năng' });
    expect(check(cv, 'sections.skills').issues[0]?.message).toContain('2 kỹ năng');
  });
});

describe('email và SĐT', () => {
  it.each([
    ['an@example.com', '0912 345 678', true],
    ['an@example', '0912 345 678', false],
    ['an @example.com', '', false],
    ['', '+84 912 345 678', true],
    ['', '024 3812 3456', true],
    ['', '0912 345', false],
    ['', '+65 6123 4567', true],
    ['', '12345', false],
  ])('email "%s", SĐT "%s" → %s', (email, phone, ok) => {
    const cv = goodCv();
    cv.basics.email = email;
    cv.basics.phone = phone;
    expect(check(cv, 'contact.valid').passed).toBe(ok);
  });

  it('chỉ ra đúng ô sai', () => {
    const cv = goodCv();
    cv.basics.phone = '0912';
    expect(check(cv, 'contact.valid').issues.map((i) => i.field)).toEqual(['basics.phone']);
  });
});

describe('mục tiêu nghề nghiệp 2–4 câu', () => {
  it('đếm câu, bỏ qua chữ viết tắt và số thập phân', () => {
    expect(countSentences('Kế toán 4 năm. Thành thạo MISA! Mong muốn phát triển?')).toBe(3);
    expect(
      countSentences('Sống tại TP. Hồ Chí Minh, GPA 3.6/4 và IELTS 7.0. Mong muốn làm kiểm toán.'),
    ).toBe(2);
    expect(countSentences('Dòng một không dấu chấm\nDòng hai cũng vậy')).toBe(2);
  });

  it('một câu là quá ngắn, sáu câu là quá dài', () => {
    const cv = goodCv();
    cv.basics.summary =
      'Kế toán tổng hợp có 4 năm kinh nghiệm trong doanh nghiệp sản xuất và thương mại.';
    expect(check(cv, 'summary.length')).toMatchObject({ passed: false });
    expect(check(cv, 'summary.length').issues[0]?.message).toContain('hơi ngắn');
    cv.basics.summary = Array.from(
      { length: 6 },
      (_, i) => `Câu thứ ${i + 1} nói về kinh nghiệm kế toán.`,
    ).join(' ');
    expect(check(cv, 'summary.length').issues[0]?.message).toContain('hơi dài');
  });
});

describe('gạch đầu dòng', () => {
  it.each([
    ['Xây dựng quy trình đối chiếu công nợ', 'verb'],
    ['• Triển khai chiến dịch quảng cáo', 'verb'],
    ['Chủ động đề xuất mẫu báo cáo mới', 'verb'],
    ['Lên kế hoạch nội dung hằng tháng', 'verb'],
    ['Tham gia dự án chuyển đổi số', 'weak'],
    ['Chịu trách nhiệm quản lý kho', 'weak'],
    ['Doanh số tăng 20% so với cùng kỳ', 'none'],
    ['Built a dashboard in Power BI', 'verb'],
    ['Spearheaded the migration to BigQuery', 'verb'],
    ['Successfully launched 3 campaigns', 'verb'],
    ['Manages a team of 5', 'verb'],
    ['Responsible for monthly reporting', 'weak'],
    ['Worked on the checkout page', 'weak'],
    ['Monthly reporting for the sales team', 'none'],
  ])('"%s" → %s', (text, kind) => {
    expect(classifyBulletStart(text)).toBe(kind);
  });

  it('dưới 70% gạch mở đầu bằng động từ thì không đạt, liệt kê đúng gạch cần sửa', () => {
    const cv = goodCv();
    cv.work[0]!.highlights = [
      'Tham gia lập báo cáo',
      'Báo cáo thuế hằng tháng',
      'Doanh thu ổn định',
    ];
    const result = check(cv, 'bullets.actionVerb');
    expect(result.passed).toBe(false);
    expect(result.detail).toBe('3/5 gạch (60%), cần từ 70%');
    expect(result.issues.map((i) => i.field)).toEqual([
      'work.0.highlights.0',
      'work.0.highlights.2',
    ]);
    expect(result.issues[0]?.message).toContain('chỉ nói nhiệm vụ');
  });

  it('số liệu: ít nhất 30% gạch có con số; placeholder không tính là số liệu', () => {
    const cv = goodCv();
    cv.work[0]!.highlights = [
      'Lập báo cáo tài chính quý',
      'Tăng [X%] doanh thu',
      'Chuẩn hóa mẫu đối chiếu',
    ];
    cv.work[1]!.highlights = ['Hạch toán chứng từ trên MISA', 'Đối chiếu công nợ nhà cung cấp'];
    const result = check(cv, 'bullets.metrics');
    expect(result).toMatchObject({ passed: false, detail: '0/5 gạch có số liệu (0%), nên từ 30%' });
    cv.work[1]!.highlights = [
      'Hạch toán khoảng 400 chứng từ mỗi tháng',
      'Đối chiếu công nợ với 50 nhà cung cấp',
    ];
    expect(check(cv, 'bullets.metrics').passed).toBe(true);
  });

  it('gạch quá dài, kinh nghiệm chỉ có 1 gạch', () => {
    const cv = goodCv();
    cv.work[1]!.highlights = [`Hạch toán ${'chứng từ '.repeat(30)}`];
    const issues = check(cv, 'bullets.length').issues;
    expect(issues.map((i) => i.field)).toEqual(['work.1.highlights.0', 'work.1.highlights']);
  });

  it('có kinh nghiệm nhưng chưa có gạch nào: chỉ mục độ dài nhắc thêm gạch; động từ, số liệu không áp dụng', () => {
    const cv = goodCv();
    for (const w of cv.work) w.highlights = [];
    expect(check(cv, 'bullets.length')).toMatchObject({ applicable: true, passed: false });
    expect(check(cv, 'bullets.length').issues[0]?.field).toBe('work.0.highlights');
    for (const id of ['bullets.actionVerb', 'bullets.metrics'] as const) {
      expect(check(cv, id)).toMatchObject({ applicable: false, passed: false, issues: [] });
    }
  });
});

describe('ngày tháng nhất quán', () => {
  it('kết thúc trước bắt đầu, ngày ở tương lai, thiếu ngày', () => {
    const cv = goodCv();
    cv.work[1]!.startDate = '2022-05';
    cv.work[1]!.endDate = '2021-02';
    expect(check(cv, 'dates.consistent').issues).toEqual([
      expect.objectContaining({
        field: 'work.1.endDate',
        message: expect.stringContaining('trước ngày bắt đầu'),
      }),
    ]);

    const future = goodCv();
    future.work[0]!.startDate = '2027-01';
    future.work[1]!.endDate = '2027-06';
    expect(check(future, 'dates.consistent').issues.map((i) => i.field)).toEqual([
      'work.0.startDate',
      'work.1.endDate',
    ]);

    const missing = goodCv();
    missing.work[1]!.endDate = '';
    missing.work[1]!.startDate = '';
    missing.work[0]!.isCurrent = false;
    expect(check(missing, 'dates.consistent').issues.map((i) => i.field)).toEqual([
      'work.0.endDate',
      'work.1.startDate',
    ]);
  });

  it('học vấn được ghi ngày tốt nghiệp dự kiến ở tương lai', () => {
    const cv = goodCv();
    cv.education[0]!.endDate = '2027-06';
    expect(check(cv, 'dates.consistent').passed).toBe(true);
  });

  it('cùng một kiểu ghi ngày: báo chỗ ghi khác số đông', () => {
    const cv = goodCv();
    cv.education[0]!.startDate = '2016';
    cv.education[0]!.endDate = '2020';
    const result = check(cv, 'dates.consistent');
    expect(result.passed).toBe(false);
    expect(result.issues.map((i) => i.field)).toEqual([
      'education.0.startDate',
      'education.0.endDate',
    ]);
    expect(result.issues[0]?.message).toContain('ghi tháng/năm');
  });

  it('"Hiện tại" thì không cần ngày kết thúc', () => {
    const cv = goodCv();
    cv.work[0]!.endDate = '';
    cv.work[0]!.isCurrent = true;
    expect(check(cv, 'dates.consistent').passed).toBe(true);
  });
});

describe('chữ trong CV', () => {
  it('còn placeholder: liệt kê từng chỗ (dùng findPlaceholders)', () => {
    const cv = goodCv();
    cv.work[0]!.highlights[1] = 'Rút ngắn thời gian khóa sổ [X ngày] nhờ chuẩn hóa mẫu đối chiếu.';
    cv.basics.summary += ' Mong muốn đóng góp cho [tên công ty].';
    const result = check(cv, 'text.placeholders');
    expect(result.passed).toBe(false);
    expect(result.issues.map((i) => i.field)).toEqual(['basics.summary', 'work.0.highlights.1']);
    expect(result.issues[1]?.message).toContain('[X ngày]');
  });

  it('ký tự lỗi ▯ / icon font ở bất kỳ ô nào', () => {
    const cv = goodCv();
    cv.basics.email = 'an.nguyen@example.com';
    cv.skills[0]!.name = 'MISA ▯';
    expect(check(cv, 'text.clean').issues.map((i) => i.field)).toEqual([
      'basics.email',
      'skills.0.name',
    ]);
  });

  it('CV tiếng Anh lẫn đoạn tiếng Việt thì báo; tên riêng tiếng Việt thì không', () => {
    const cv = goodCv();
    cv.language = 'en';
    cv.basics.summary =
      'Accountant with 4 years of experience in manufacturing companies. Skilled at MISA and Excel, and at working with external auditors.';
    for (const w of cv.work) {
      w.highlights = [
        'Prepared quarterly financial statements for 3 entities at Công ty TNHH Thanh Lam',
        'Reduced month-end closing from 7 to 4 days by standardising reconciliation templates',
      ];
    }
    expect(check(cv, 'text.language').passed).toBe(true);
    cv.work[1]!.highlights[0] = 'Hạch toán khoảng 400 chứng từ mỗi tháng và đối chiếu với kho';
    const result = check(cv, 'text.language');
    expect(result.passed).toBe(false);
    expect(result.issues.map((i) => i.field)).toEqual(['work.1.highlights.0']);
    expect(result.issues[0]?.message).toContain('tiếng Việt');
  });

  it('CV tiếng Việt: thuật ngữ tiếng Anh không bị báo, cả câu tiếng Anh thì có', () => {
    expect(
      clearTextLanguage('Chạy quảng cáo Facebook Ads và Google Ads cho 5 thương hiệu mỹ phẩm'),
    ).toBe('vi');
    expect(
      clearTextLanguage('Managed social media for Công ty TNHH Mỹ phẩm Thanh Lam brand'),
    ).toBeNull();
    expect(clearTextLanguage('Quan ly fanpage va chay quang cao cho cong ty')).toBeNull();
    const cv = goodCv();
    cv.work[0]!.highlights[2] =
      'Worked with the external auditors on the annual audit of the company';
    expect(check(cv, 'text.language').issues.map((i) => i.field)).toEqual(['work.0.highlights.2']);
  });
});

describe('độ dài cả CV', () => {
  it('ước tính số trang: CV trống quá ngắn (dưới nửa trang), CV đủ ý 1–2 trang, CV rất dài quá 2 trang', () => {
    expect(estimatePages(createEmptyCv())).toBeLessThan(0.5);
    // Đo thật trên 4 mẫu: 0,64–0,71 trang
    const pages = estimatePages(goodCv());
    expect(pages).toBeGreaterThanOrEqual(0.5);
    expect(pages).toBeLessThanOrEqual(2);

    const long = goodCv();
    long.work = Array.from({ length: 10 }, (_, i) =>
      createListItem('work', {
        name: `Công ty ${i + 1}`,
        position: 'Kế toán',
        startDate: `${2010 + i}-01`,
        endDate: `${2010 + i}-12`,
        highlights: Array.from(
          { length: 6 },
          () =>
            'Lập báo cáo tài chính và đối chiếu số liệu với ngân hàng, kho và nhà cung cấp mỗi tháng.',
        ),
      }),
    );
    expect(estimatePages(long)).toBeGreaterThan(2);
    expect(check(long, 'length.total')).toMatchObject({ passed: false });
    expect(check(long, 'length.total').issues[0]?.message).toContain('khá dài');
  });
});

describe('tên trường dễ hiểu', () => {
  it.each([
    ['basics.summary', 'Cá nhân · Mục tiêu nghề nghiệp'],
    ['basics.name', 'Cá nhân · Họ và tên'],
    ['work.0.highlights.2', 'Kinh nghiệm 1 · Gạch đầu dòng 3'],
    ['work.1.name', 'Kinh nghiệm 2 · Công ty'],
    ['work.1.endDate', 'Kinh nghiệm 2 · Ngày kết thúc'],
    ['education', 'Học vấn'],
    ['skills.3.name', 'Kỹ năng 4'],
    ['languages.0.certificate', 'Ngoại ngữ 1 · Chứng chỉ'],
    ['certificates.1.name', 'Chứng chỉ 2 · Tên chứng chỉ'],
    ['basics.location.address', 'Cá nhân · Địa chỉ'],
  ])('%s → %s', (path, label) => {
    expect(describeFieldPath(path)).toBe(label);
  });
});
