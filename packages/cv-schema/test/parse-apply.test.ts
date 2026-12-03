import { describe, expect, it } from 'vitest';
import {
  PARSE_FILE_MESSAGES,
  applyParsedCv,
  checkParseFile,
  createEmptyCv,
  createListItem,
  defaultParseChoices,
  fieldPathToParseSection,
  type Cv,
} from '../src/index.js';

function currentCv(): Cv {
  const cv = createEmptyCv({ language: 'vi', template: 'ats' });
  cv.basics.name = 'Lê Thị Mai';
  cv.basics.email = 'mai.cu@example.com';
  cv.basics.image = 'data:image/png;base64,AAAA';
  cv.basics.summary = 'Mục tiêu cũ.';
  cv.target.industry = 'Marketing – Truyền thông';
  cv.work = [createListItem('work', { name: 'Công ty A', position: 'Nhân viên' })];
  cv.skills = [createListItem('skills', { name: 'Excel' })];
  cv.languages = [
    createListItem('languages', { language: 'Tiếng Anh', fluency: null, certificate: '' }),
  ];
  return cv;
}

function parsedCv(): Cv {
  const cv = createEmptyCv({ language: 'en' });
  cv.basics.name = 'Le Thi Mai';
  cv.basics.email = 'mai.moi@example.com';
  cv.basics.phone = '+84912345678';
  cv.basics.summary = 'New summary.';
  cv.work = [
    createListItem('work', { name: 'cong ty a', position: 'NHÂN VIÊN' }),
    createListItem('work', { name: 'Công ty B', position: 'Trưởng nhóm' }),
  ];
  cv.skills = [
    createListItem('skills', { name: 'excel' }),
    createListItem('skills', { name: 'SQL' }),
  ];
  cv.languages = [
    createListItem('languages', {
      language: 'Tiếng Anh',
      fluency: 'fluent',
      certificate: 'IELTS 7.0',
    }),
  ];
  return cv;
}

describe('defaultParseChoices', () => {
  it('Bỏ qua khi file không có mục đó, Ghi đè khi CV đang trống, Gộp khi cả hai cùng có', () => {
    const choices = defaultParseChoices(currentCv(), parsedCv());
    expect(choices.basics).toBe('merge');
    expect(choices.summary).toBe('merge');
    expect(choices.work).toBe('merge');
    expect(choices.education).toBe('skip');
    const empty = defaultParseChoices(createEmptyCv(), parsedCv());
    expect(empty.work).toBe('overwrite');
    expect(empty.basics).toBe('overwrite');
  });
});

describe('applyParsedCv', () => {
  it('không có lựa chọn nào thì không đổi gì (chỉ ngôn ngữ theo tham số)', () => {
    const current = currentCv();
    const next = applyParsedCv(current, parsedCv(), { choices: {}, language: 'vi' });
    expect(next).toEqual(current);
  });

  it('không sửa object CV hiện tại', () => {
    const current = currentCv();
    const snapshot = structuredClone(current);
    applyParsedCv(current, parsedCv(), {
      choices: { basics: 'overwrite', work: 'overwrite', skills: 'merge' },
    });
    expect(current).toEqual(snapshot);
  });

  it('Thông tin cá nhân: Gộp chỉ điền chỗ trống, Ghi đè lấy giá trị mới nhưng giữ trường file không có', () => {
    const merged = applyParsedCv(currentCv(), parsedCv(), { choices: { basics: 'merge' } });
    expect(merged.basics.name).toBe('Lê Thị Mai');
    expect(merged.basics.email).toBe('mai.cu@example.com');
    expect(merged.basics.phone).toBe('+84912345678');

    const overwritten = applyParsedCv(currentCv(), parsedCv(), {
      choices: { basics: 'overwrite' },
    });
    expect(overwritten.basics.name).toBe('Le Thi Mai');
    expect(overwritten.basics.email).toBe('mai.moi@example.com');
    // Ảnh đại diện, mẫu CV, định hướng luôn giữ
    expect(overwritten.basics.image).toBe('data:image/png;base64,AAAA');
    expect(overwritten.template).toBe('ats');
    expect(overwritten.target.industry).toBe('Marketing – Truyền thông');
  });

  it('Mục tiêu: Gộp không thay đoạn đã có, Ghi đè thì thay', () => {
    expect(
      applyParsedCv(currentCv(), parsedCv(), { choices: { summary: 'merge' } }).basics.summary,
    ).toBe('Mục tiêu cũ.');
    expect(
      applyParsedCv(currentCv(), parsedCv(), { choices: { summary: 'overwrite' } }).basics.summary,
    ).toBe('New summary.');
  });

  it('Danh sách: Gộp bỏ phần tử trùng (không phân biệt dấu, hoa thường), Ghi đè thay cả danh sách', () => {
    const merged = applyParsedCv(currentCv(), parsedCv(), {
      choices: { work: 'merge', skills: 'merge', languages: 'merge' },
    });
    expect(merged.work.map((w) => w.name)).toEqual(['Công ty A', 'Công ty B']);
    expect(merged.skills.map((s) => s.name)).toEqual(['Excel', 'SQL']);
    // Ngoại ngữ trùng: bổ sung trình độ và chứng chỉ còn trống
    expect(merged.languages).toHaveLength(1);
    expect(merged.languages[0]).toMatchObject({ fluency: 'fluent', certificate: 'IELTS 7.0' });

    const overwritten = applyParsedCv(currentCv(), parsedCv(), { choices: { work: 'overwrite' } });
    expect(overwritten.work.map((w) => w.name)).toEqual(['cong ty a', 'Công ty B']);
  });

  it('Ghi đè một mục mà file không có dữ liệu: giữ nguyên (không xóa dữ liệu cũ)', () => {
    const next = applyParsedCv(currentCv(), parsedCv(), { choices: { education: 'overwrite' } });
    expect(next.education).toEqual([]);
    const withEducation = currentCv();
    withEducation.education = [createListItem('education', { institution: 'Trường X' })];
    expect(
      applyParsedCv(withEducation, parsedCv(), { choices: { education: 'overwrite' } }).education,
    ).toHaveLength(1);
  });

  it('ngôn ngữ CV: mặc định theo ngôn ngữ nhận diện, người dùng đổi được', () => {
    expect(applyParsedCv(currentCv(), parsedCv(), { choices: {} }).language).toBe('en');
    expect(applyParsedCv(currentCv(), parsedCv(), { choices: {}, language: 'vi' }).language).toBe(
      'vi',
    );
  });

  it('giá trị "chưa chắc" chỉ được dùng khi người dùng tick, và theo lựa chọn của mục', () => {
    const accepted = [{ field: 'basics.location.address', value: 'Số 25 ngõ 102 Trần Duy Hưng' }];
    const withAddress = applyParsedCv(createEmptyCv(), parsedCv(), {
      choices: { basics: 'overwrite' },
      acceptedUncertain: accepted,
    });
    expect(withAddress.basics.location.address).toBe('Số 25 ngõ 102 Trần Duy Hưng');
    const skipped = applyParsedCv(createEmptyCv(), parsedCv(), {
      choices: { basics: 'skip' },
      acceptedUncertain: accepted,
    });
    expect(skipped.basics.location.address).toBe('');
  });
});

describe('fieldPathToParseSection', () => {
  it('đổi đường dẫn trường thành mục ở màn xem lại', () => {
    expect(fieldPathToParseSection('basics.summary')).toBe('summary');
    expect(fieldPathToParseSection('basics.location.address')).toBe('basics');
    expect(fieldPathToParseSection('work.1.name')).toBe('work');
    expect(fieldPathToParseSection('languages.0.certificate')).toBe('languages');
    expect(fieldPathToParseSection('template')).toBeNull();
  });
});

describe('checkParseFile (kiểm tra nhanh phía trình duyệt)', () => {
  it.each([
    ['cv.pdf', 1000, null],
    ['CV.DOCX', 1000, null],
    ['anh-chup.JPG', 1000, null],
    ['cv.jpeg', 1000, null],
    ['cv.txt', 1000, null],
    ['cv.doc', 1000, PARSE_FILE_MESSAGES.doc],
    ['cv.odt', 1000, PARSE_FILE_MESSAGES.odt],
    ['cv.heic', 1000, PARSE_FILE_MESSAGES.image],
    ['cv.exe', 1000, PARSE_FILE_MESSAGES.unknown],
    ['cv', 1000, PARSE_FILE_MESSAGES.unknown],
    ['cv.pdf', 0, PARSE_FILE_MESSAGES.empty],
    ['cv.pdf', 5 * 1024 * 1024 + 1, PARSE_FILE_MESSAGES.tooLarge],
  ])('%s (%i byte) → %s', (name, size, message) => {
    expect(checkParseFile({ name, size })).toBe(message);
  });

  it('câu lỗi .doc gợi ý lưu lại thành DOCX/PDF', () => {
    expect(PARSE_FILE_MESSAGES.doc).toContain('lưu lại thành DOCX hoặc PDF');
    expect(PARSE_FILE_MESSAGES.tooLarge).toContain('5 MB');
  });
});
