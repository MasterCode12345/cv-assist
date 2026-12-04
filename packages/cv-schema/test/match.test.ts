import { describe, expect, it } from 'vitest';
import {
  JobRequirementsSchema,
  applyMatchSuggestion,
  codeMatchSuggestions,
  createEmptyCv,
  createListItem,
  cvExperience,
  educationLevelOf,
  experienceRatio,
  findUnfairRequirements,
  matchCv,
  matchGroup,
  separateUnfairRequirements,
  skillMatchKey,
  statedYearsOfExperience,
  unfairCategory,
  workYears,
  yearsBucketText,
  type Cv,
  type JobRequirements,
} from '../src/index.js';
import { SAMPLE_CV_VI } from '../src/samples.js';

const NOW = new Date('2026-12-04T10:00:00+07:00');

/** CV kế toán GIẢ (không phải CV thật). */
function accountantCv(): Cv {
  const cv = createEmptyCv({ language: 'vi' });
  cv.basics.name = 'Lê Thị Mẫu';
  cv.basics.label = 'Kế toán viên';
  cv.basics.email = 'mau.le@example.com';
  cv.basics.summary = 'Kế toán viên với kinh nghiệm lập báo cáo thuế và đối chiếu công nợ.';
  cv.work = [
    createListItem('work', {
      name: 'Công ty TNHH Mẫu Một',
      position: 'Kế toán viên',
      startDate: '2023-01',
      isCurrent: true,
      highlights: [
        'Lập báo cáo thuế GTGT hằng tháng bằng phần mềm MISA.',
        'Đối chiếu công nợ với 40 nhà cung cấp.',
      ],
    }),
    createListItem('work', {
      name: 'Công ty Cổ phần Mẫu Hai',
      position: 'Thực tập sinh kế toán',
      startDate: '2022-06',
      endDate: '2022-12',
    }),
  ];
  cv.education = [
    createListItem('education', {
      institution: 'Trường Cao đẳng Kinh tế Mẫu',
      studyType: 'Cao đẳng',
      area: 'Kế toán doanh nghiệp',
    }),
  ];
  cv.skills = ['Tin học văn phòng', 'MS Excel nâng cao', 'Giao tiếp', 'Kế toán thuế'].map((name) =>
    createListItem('skills', { name }),
  );
  cv.languages = [createListItem('languages', { language: 'Tiếng Anh', certificate: 'TOEIC 550' })];
  return cv;
}

const REQUIREMENTS: JobRequirements = JobRequirementsSchema.parse({
  jobTitle: 'Kế toán tổng hợp',
  requiredSkills: [
    { name: 'Excel', aliases: ['Microsoft Excel'] },
    { name: 'MISA', aliases: [] },
    { name: 'Báo cáo thuế', aliases: ['Tax reporting'] },
    { name: 'Báo cáo tài chính', aliases: [] },
  ],
  preferredSkills: [{ name: 'Power BI', aliases: ['PowerBI'] }],
  minYearsOfExperience: 2,
  education: { level: 'college', fields: ['Kế toán', 'Tài chính'] },
  languages: [{ language: 'Tiếng Anh', level: 'TOEIC 500' }],
  excluded: [],
});

describe('skillMatchKey', () => {
  it('gộp biến thể tên kỹ năng, giữ khác biệt thật sự', () => {
    expect(skillMatchKey('MS Excel nâng cao')).toBe('excel');
    expect(skillMatchKey('Microsoft Excel')).toBe('excel');
    expect(skillMatchKey('ReactJS')).toBe(skillMatchKey('React.js'));
    expect(skillMatchKey('React.js')).toBe('react');
    expect(skillMatchKey('Kế toán thuế')).toBe('ke toan thue');
    expect(skillMatchKey('Excel VBA')).not.toBe('excel');
    expect(skillMatchKey('C++')).toBe('c++');
    expect(skillMatchKey('C#')).not.toBe(skillMatchKey('C'));
    expect(skillMatchKey('Đàm phán & thuyết trình')).toBe(
      skillMatchKey('Đàm phán và thuyết trình'),
    );
  });
});

describe('matchCv (so khớp bằng code)', () => {
  it('tính tỉ lệ từng nhóm, tìm từ khóa cả trong mục Kỹ năng lẫn câu chữ', () => {
    const result = matchCv(accountantCv(), REQUIREMENTS, { now: NOW });
    const byName = Object.fromEntries(result.keywords.map((k) => [k.name, k]));
    expect(byName['Excel']).toMatchObject({ matched: true, field: 'skills.1.name' });
    expect(byName['MISA']).toMatchObject({ matched: true, field: 'work.0.highlights.0' });
    expect(byName['Báo cáo thuế']).toMatchObject({ matched: true, field: 'basics.summary' });
    expect(byName['Báo cáo tài chính']).toMatchObject({ matched: false });
    expect(byName['Báo cáo tài chính']).not.toHaveProperty('field');
    expect(byName['Power BI']).toMatchObject({ matched: false, group: 'preferredSkills' });
    expect(byName['Tiếng Anh (TOEIC 500)']).toMatchObject({
      matched: true,
      field: 'languages.0.language',
    });

    expect(matchGroup(result, 'requiredSkills')).toMatchObject({
      ratio: 0.75,
      detail: '3/4 kỹ năng',
    });
    expect(matchGroup(result, 'preferredSkills').ratio).toBe(0);
    // 2023-01 → nay (2026-12) và 06–12/2022: 4 năm + 7 tháng ≈ 4,5 năm
    expect(result.cvYears).toBe(4.5);
    expect(matchGroup(result, 'experience')).toMatchObject({ ratio: 1 });
    // Bậc học đạt (Cao đẳng), chuyên ngành "Kế toán" có trong "Kế toán doanh nghiệp"
    expect(matchGroup(result, 'education').ratio).toBe(1);
    expect(matchGroup(result, 'languages').ratio).toBe(1);
    // 40·0,75 + 15·0 + 20 + 10 + 15 = 75
    expect(result.score).toBe(75);
  });

  it('khoảng tự chọn ở định hướng đứng trước ngày làm việc, tính theo cận dưới, không thành số cụ thể', () => {
    const cv = accountantCv();
    cv.target.yearsOfExperience = 1; // "1–2 năm"
    const result = matchCv(cv, REQUIREMENTS, { now: NOW });
    expect(matchGroup(result, 'experience')).toMatchObject({
      ratio: 0.5,
      detail: 'CV: 1–2 năm · Yêu cầu: 2 năm · Ghi rõ số năm vào mục tiêu để so chính xác',
    });
    expect(result.cvYears).toBeNull();
    expect(result.cvYearsRange).toEqual({ bucket: '1-2', min: 1, max: 2 });
  });

  it('khoảng năm: đạt khi cận dưới đủ; chỉ nhắc ghi rõ số năm khi yêu cầu nằm trong khoảng', () => {
    const cv = accountantCv();
    const experience = (target: number, minYears: number) =>
      matchGroup(
        matchCv(
          { ...cv, target: { ...cv.target, yearsOfExperience: target } },
          { ...REQUIREMENTS, minYearsOfExperience: minYears },
          { now: NOW },
        ),
        'experience',
      );
    // "3–5 năm" lưu là 3
    expect(experience(3, 2)).toMatchObject({ ratio: 1, detail: 'CV: 3–5 năm · Yêu cầu: 2 năm' });
    expect(experience(3, 4)).toMatchObject({
      ratio: 0.75,
      detail: 'CV: 3–5 năm · Yêu cầu: 4 năm · Ghi rõ số năm vào mục tiêu để so chính xác',
    });
    expect(experience(3, 8)).toMatchObject({
      ratio: 0.375,
      detail: 'CV: 3–5 năm · Yêu cầu: 8 năm',
    });
    // "Trên 10 năm" lưu là 11: không phải 11 năm
    expect(experience(11, 5)).toMatchObject({
      ratio: 1,
      detail: 'CV: trên 10 năm · Yêu cầu: 5 năm',
    });
    expect(experience(11, 12).ratio).toBeCloseTo(10 / 12);
    expect(experience(11, 12).detail).toContain('Ghi rõ số năm');
    // "Chưa có kinh nghiệm" và "Dưới 1 năm" (lưu là 0,5)
    expect(experience(0, 1)).toMatchObject({
      ratio: 0,
      detail: 'CV: chưa có kinh nghiệm · Yêu cầu: 1 năm',
    });
    expect(experience(0.5, 2)).toMatchObject({
      ratio: 0,
      detail: 'CV: dưới 1 năm · Yêu cầu: 2 năm',
    });
  });

  it('cvExperience: số tự ghi → khoảng ở định hướng → ngày làm việc; experienceRatio; yearsBucketText', () => {
    const cv = accountantCv();
    expect(cvExperience(cv, NOW)).toEqual({ kind: 'years', years: 4.5, source: 'work' });
    cv.target.yearsOfExperience = 6;
    expect(cvExperience(cv, NOW)).toEqual({ kind: 'range', bucket: '6-10' });
    cv.basics.summary = 'Kế toán viên với 7 năm kinh nghiệm.';
    expect(cvExperience(cv, NOW)).toEqual({ kind: 'years', years: 7, source: 'summary' });
    expect(cvExperience(createEmptyCv(), NOW)).toBeNull();

    expect(experienceRatio({ kind: 'range', bucket: '6-10' }, 8)).toBe(0.75);
    expect(experienceRatio({ kind: 'years', years: 9, source: 'work' }, 8)).toBe(1);
    expect(experienceRatio(null, 2)).toBe(0);
    expect(experienceRatio({ kind: 'range', bucket: '3-5' }, 0)).toBe(0);

    expect(yearsBucketText('3-5', 'vi')).toBe('3–5 năm');
    expect(yearsBucketText('10+', 'vi')).toBe('trên 10 năm');
    expect(yearsBucketText('1-2', 'en')).toBe('1–2 years');
    expect(yearsBucketText('lt1', 'en')).toBe('less than 1 year');
  });

  it('số năm tự viết trong mục tiêu đứng trước số tự khai ở định hướng và ngày làm việc', () => {
    const cv = accountantCv();
    cv.target.yearsOfExperience = 1;
    cv.basics.summary = 'Kế toán viên với 1,5 năm kinh nghiệm lập báo cáo thuế.';
    expect(matchGroup(matchCv(cv, REQUIREMENTS, { now: NOW }), 'experience')).toMatchObject({
      ratio: 0.75,
      detail: 'CV: 1,5 năm · Yêu cầu: 2 năm',
    });
    // Chỗ trống "[X] năm" không phải số: dùng khoảng ở định hướng
    cv.basics.summary = 'Kế toán viên với [X] năm kinh nghiệm.';
    const result = matchCv(cv, REQUIREMENTS, { now: NOW });
    expect(result.cvYears).toBeNull();
    expect(result.cvYearsRange).toMatchObject({ bucket: '1-2' });
  });

  it('statedYearsOfExperience: số năm tự ghi; chỗ trống, câu khác nghĩa hay không có thì null', () => {
    expect(
      statedYearsOfExperience('Lập trình viên Frontend với 3 năm kinh nghiệm xây dựng web.'),
    ).toBe(3);
    expect(statedYearsOfExperience('Kế toán có hơn 2,5 năm làm việc tại doanh nghiệp.')).toBe(2.5);
    expect(statedYearsOfExperience('Data analyst with 5+ years of hands-on experience.')).toBe(5);
    expect(statedYearsOfExperience('Có [X] năm kinh nghiệm React.')).toBeNull();
    expect(statedYearsOfExperience('Mong muốn phát triển trong 2 năm tới.')).toBeNull();
    expect(statedYearsOfExperience('Có 300 năm kinh nghiệm.')).toBeNull();
    expect(statedYearsOfExperience('')).toBeNull();
  });

  it('nhóm tin không nêu thì không tính vào điểm; không có nhóm nào thì điểm null', () => {
    const onlySkills = {
      ...REQUIREMENTS,
      preferredSkills: [],
      languages: [],
      minYearsOfExperience: 0,
    };
    const result = matchCv(accountantCv(), {
      ...onlySkills,
      education: { level: 'none', fields: [] },
    });
    expect(result.groups.filter((g) => g.applicable).map((g) => g.id)).toEqual(['requiredSkills']);
    expect(result.score).toBe(75);
    const empty = matchCv(accountantCv(), {
      ...onlySkills,
      requiredSkills: [],
      education: { level: 'none', fields: [] },
    });
    expect(empty.score).toBeNull();
  });

  it('không đọc thông tin cá nhân (tên, email) và không dùng yêu cầu bị loại', () => {
    const cv = accountantCv();
    const result = matchCv(cv, {
      ...REQUIREMENTS,
      requiredSkills: [{ name: 'Lê Thị Mẫu', aliases: ['example'] }],
      excluded: [{ category: 'gender', text: 'Nữ' }],
    });
    expect(result.keywords[0]).toMatchObject({ matched: false });
    expect(JSON.stringify(result)).not.toContain('Nữ');
  });

  it('từ khóa 1–2 ký tự chỉ khớp đúng tên kỹ năng, không khớp trong câu', () => {
    const cv = accountantCv();
    cv.basics.summary = 'Kế toán viên, có thể làm việc với R và C khi cần.';
    const rq = { ...REQUIREMENTS, requiredSkills: [{ name: 'R', aliases: [] }] };
    expect(matchCv(cv, rq).keywords[0]?.matched).toBe(false);
    cv.skills.push(createListItem('skills', { name: 'R' }));
    expect(matchCv(cv, rq).keywords[0]).toMatchObject({ matched: true, field: 'skills.4.name' });
  });

  it('CV mẫu Frontend với yêu cầu Frontend', () => {
    const result = matchCv(SAMPLE_CV_VI, {
      ...REQUIREMENTS,
      requiredSkills: [
        { name: 'ReactJS', aliases: [] },
        { name: 'TypeScript', aliases: [] },
        { name: 'Vue', aliases: [] },
      ],
      preferredSkills: [{ name: 'GraphQL', aliases: [] }],
      education: { level: 'bachelor', fields: ['Công nghệ thông tin', 'Kỹ thuật phần mềm'] },
      languages: [{ language: 'English', level: '' }],
    });
    expect(result.keywords.filter((k) => k.matched).map((k) => k.name)).toEqual([
      'ReactJS',
      'TypeScript',
      'Vue',
      'English',
    ]);
    expect(matchGroup(result, 'education').ratio).toBe(1);
    expect(matchGroup(result, 'experience').detail).toBe('CV: 3 năm · Yêu cầu: 2 năm');
  });

  it('educationLevelOf và workYears', () => {
    expect(educationLevelOf('Cử nhân Kế toán')).toBe('bachelor');
    expect(educationLevelOf('Thạc sĩ Quản trị kinh doanh')).toBe('master');
    expect(educationLevelOf('Bachelor of Science')).toBe('bachelor');
    expect(educationLevelOf('Khóa học ngắn hạn')).toBeNull();
    const cv = createEmptyCv({ language: 'vi' });
    expect(workYears(cv, NOW)).toBeNull();
    cv.work = [
      createListItem('work', { startDate: '2020-01', endDate: '2021-12' }),
      createListItem('work', { startDate: '2021-06', endDate: '2022-12' }), // chồng nhau
    ];
    expect(workYears(cv, NOW)).toBe(3);
  });
});

describe('yêu cầu không công bằng (tuổi, giới tính, ngoại hình, hôn nhân)', () => {
  it('nhận ra từng loại, không nhầm với yêu cầu bình thường', () => {
    expect(unfairCategory('Nữ')).toBe('gender');
    expect(unfairCategory('Ưu tiên nữ')).toBe('gender');
    expect(unfairCategory('Giới tính: Nam')).toBe('gender');
    expect(unfairCategory('Độ tuổi 25-35')).toBe('age');
    expect(unfairCategory('dưới 30 tuổi')).toBe('age');
    expect(unfairCategory('Ngoại hình ưa nhìn')).toBe('appearance');
    expect(unfairCategory('Chiều cao từ 1m60')).toBe('appearance');
    expect(unfairCategory('Chưa lập gia đình')).toBe('marital');
    expect(unfairCategory('Female, aged 22-28')).toBe('gender');
    expect(unfairCategory('Single candidates only')).toBe('marital');
    for (const fair of [
      'Có 2 năm kinh nghiệm',
      'Làm việc tại Việt Nam',
      'Kế toán thuế năm tài chính',
      'Nam Định',
      'Phân tích dữ liệu',
      'Năm 2025',
      'Tuổi Trẻ Media (tên công ty)',
    ]) {
      expect(unfairCategory(fair), fair).toBeNull();
    }
  });

  it('quét tin tuyển dụng theo dòng và dấu phẩy', () => {
    const found = findUnfairRequirements(
      '- Nữ, tuổi từ 22 đến 30, ngoại hình ưa nhìn.\n- Thành thạo Excel, MISA.\n- Chưa lập gia đình.',
    );
    expect(found).toEqual([
      { category: 'gender', text: 'Nữ' },
      { category: 'age', text: 'tuổi từ 22 đến 30' },
      { category: 'appearance', text: 'ngoại hình ưa nhìn.' },
      { category: 'marital', text: 'Chưa lập gia đình.' },
    ]);
  });

  it('tách yêu cầu do model lỡ xếp vào kỹ năng / ngoại ngữ; gộp dòng trùng với phần đã tách', () => {
    const separated = separateUnfairRequirements(
      {
        ...REQUIREMENTS,
        requiredSkills: [
          ...REQUIREMENTS.requiredSkills,
          { name: 'Nam, dưới 30 tuổi, chưa lập gia đình', aliases: [] },
        ],
        preferredSkills: [{ name: 'Ngoại hình khá', aliases: [] }],
        excluded: [{ category: 'age', text: 'Nam, dưới 30 tuổi, chưa lập gia đình.' }],
      },
      'Yêu cầu:\n- Nam, dưới 30 tuổi, chưa lập gia đình.\n- Ngoại hình khá',
    );
    expect(separated.requiredSkills.map((s) => s.name)).toEqual([
      'Excel',
      'MISA',
      'Báo cáo thuế',
      'Báo cáo tài chính',
    ]);
    expect(separated.preferredSkills).toEqual([]);
    expect(separated.excluded).toEqual([
      { category: 'appearance', text: 'Ngoại hình khá' },
      { category: 'gender', text: 'Nam' },
      { category: 'age', text: 'dưới 30 tuổi' },
      { category: 'marital', text: 'chưa lập gia đình' },
    ]);
  });
});

describe('gợi ý bằng code', () => {
  it('đưa kỹ năng đã khớp lên đầu (chỉ đổi thứ tự) và đổi chức danh', () => {
    const cv = accountantCv();
    const result = matchCv(cv, REQUIREMENTS, { now: NOW });
    const suggestions = codeMatchSuggestions(cv, REQUIREMENTS, result);
    expect(suggestions.map((s) => s.id)).toEqual(['skills-order', 'label']);
    const order = suggestions[0]!;
    expect(order).toMatchObject({
      kind: 'reorder-skills',
      before: 'Tin học văn phòng, MS Excel nâng cao, Giao tiếp, Kế toán thuế',
      after: 'MS Excel nâng cao, Tin học văn phòng, Giao tiếp, Kế toán thuế',
    });
    const applied = applyMatchSuggestion(cv, order);
    expect(applied.skills.map((s) => s.name)).toEqual([
      'MS Excel nâng cao',
      'Tin học văn phòng',
      'Giao tiếp',
      'Kế toán thuế',
    ]);
    // Không thêm, không bớt kỹ năng
    expect(new Set(applied.skills.map((s) => s.id))).toEqual(new Set(cv.skills.map((s) => s.id)));
    expect(applyMatchSuggestion(cv, suggestions[1]!).basics.label).toBe('Kế toán tổng hợp');
  });

  it('chỉ đổi thứ tự TRONG từng nhóm kỹ năng (CV hiển thị theo nhóm)', () => {
    const frontend = {
      ...REQUIREMENTS,
      jobTitle: SAMPLE_CV_VI.basics.label,
      requiredSkills: ['React', 'TypeScript', 'Git', 'Figma'].map((name) => ({
        name,
        aliases: [],
      })),
      preferredSkills: [{ name: 'Next.js', aliases: [] }],
    };
    // Đã khớp đều đứng đầu nhóm của chúng (Git, Figma đầu nhóm công cụ): không có gì để gợi ý
    const none = codeMatchSuggestions(SAMPLE_CV_VI, frontend, matchCv(SAMPLE_CV_VI, frontend));
    expect(none).toEqual([]);
    const withSoft = {
      ...frontend,
      requiredSkills: [...frontend.requiredSkills, { name: 'Giao tiếp', aliases: [] }],
    };
    const [order] = codeMatchSuggestions(SAMPLE_CV_VI, withSoft, matchCv(SAMPLE_CV_VI, withSoft));
    expect(order).toMatchObject({
      id: 'skills-order',
      title: 'Đưa 1 kỹ năng phù hợp lên đầu nhóm của chúng',
      before:
        'React, TypeScript, Next.js, Kiểm thử với Vitest, Git, Figma, Làm việc nhóm, Giao tiếp',
      after:
        'React, TypeScript, Next.js, Kiểm thử với Vitest, Git, Figma, Giao tiếp, Làm việc nhóm',
    });
    const applied = applyMatchSuggestion(SAMPLE_CV_VI, order!);
    expect(applied.skills.filter((s) => s.category === 'soft').map((s) => s.name)).toEqual([
      'Giao tiếp',
      'Làm việc nhóm',
    ]);
  });

  it('thứ tự đã đúng hoặc chức danh đã trùng thì không gợi ý', () => {
    const cv = accountantCv();
    cv.basics.label = 'kế toán tổng hợp';
    cv.skills = [cv.skills[1]!, cv.skills[0]!, cv.skills[2]!];
    const result = matchCv(cv, REQUIREMENTS, { now: NOW });
    expect(codeMatchSuggestions(cv, REQUIREMENTS, result)).toEqual([]);
  });

  it('kỹ năng bị xóa trong lúc chờ: áp gợi ý vẫn giữ các kỹ năng còn lại', () => {
    const cv = accountantCv();
    const [suggestion] = codeMatchSuggestions(cv, REQUIREMENTS, matchCv(cv, REQUIREMENTS));
    const edited = { ...cv, skills: cv.skills.slice(1) };
    const applied = applyMatchSuggestion(edited, suggestion!);
    expect(applied.skills.map((s) => s.name).sort()).toEqual(
      edited.skills.map((s) => s.name).sort(),
    );
  });
});
