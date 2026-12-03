import type { Basics, Cv } from './cv.js';
import type { Language } from './enums.js';
import { setAtPath } from './field-path.js';
import { LIMITS } from './limits.js';

/*
 * Áp kết quả /parse vào CV hiện tại theo lựa chọn của người dùng ở màn xem lại.
 * Dùng chung cho bản demo và vnejob. Không có lựa chọn nào thì mục đó được bỏ qua:
 * KHÔNG bao giờ ghi đè dữ liệu khi người dùng chưa chọn.
 */

/** Các mục ở màn xem lại, theo thứ tự hiển thị. */
export const PARSE_SECTIONS = [
  'basics',
  'summary',
  'work',
  'education',
  'skills',
  'languages',
  'certificates',
  'awards',
  'projects',
  'activities',
  'interests',
] as const;
export type ParseSection = (typeof PARSE_SECTIONS)[number];

/** Ghi đè: dùng dữ liệu mới · Gộp: giữ dữ liệu cũ, thêm phần mới chưa có · Bỏ qua: không đổi. */
export const PARSE_CHOICES = ['overwrite', 'merge', 'skip'] as const;
export type ParseChoice = (typeof PARSE_CHOICES)[number];

export const PARSE_SECTION_LABELS: Record<ParseSection, string> = {
  basics: 'Thông tin cá nhân',
  summary: 'Mục tiêu nghề nghiệp',
  work: 'Kinh nghiệm',
  education: 'Học vấn',
  skills: 'Kỹ năng',
  languages: 'Ngoại ngữ',
  certificates: 'Chứng chỉ',
  awards: 'Giải thưởng',
  projects: 'Dự án',
  activities: 'Hoạt động',
  interests: 'Sở thích',
};

export const PARSE_CHOICE_LABELS: Record<ParseChoice, string> = {
  overwrite: 'Ghi đè',
  merge: 'Gộp',
  skip: 'Bỏ qua',
};

/** Mục ở màn xem lại chứa trường này: "basics.summary" → summary, "work.0.name" → work. */
export function fieldPathToParseSection(path: string): ParseSection | null {
  if (path === 'basics.summary') return 'summary';
  const head = path.split('.')[0] ?? '';
  return (PARSE_SECTIONS as readonly string[]).includes(head) ? (head as ParseSection) : null;
}

type ListSection = Exclude<ParseSection, 'basics' | 'summary'>;

/** Các trường đơn của mục Thông tin cá nhân được bóc tách (ảnh đại diện thì không). */
const BASIC_FIELDS = ['name', 'label', 'email', 'phone', 'dateOfBirth', 'url'] as const;

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/^tieng\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Khóa so trùng của một phần tử trong từng mục (bỏ dấu, không phân biệt hoa thường). */
const ITEM_KEY: { [K in ListSection]: (item: Cv[K][number]) => string } = {
  work: (w) => `${fold(w.name)}|${fold(w.position)}`,
  education: (e) => `${fold(e.institution)}|${fold(e.area)}`,
  skills: (s) => fold(s.name),
  languages: (l) => fold(l.language),
  certificates: (c) => fold(c.name),
  awards: (a) => fold(a.title),
  projects: (p) => fold(p.name),
  activities: (a) => `${fold(a.organization)}|${fold(a.position)}`,
  interests: (i) => fold(i.name),
};

const basicsHasData = (b: Basics) =>
  BASIC_FIELDS.some((f) => b[f].trim()) ||
  Boolean(b.location.address.trim() || b.location.city.trim() || b.gender || b.profiles.length);

/** Mục này của CV có dữ liệu hay không. */
export function parseSectionHasData(cv: Cv, section: ParseSection): boolean {
  if (section === 'basics') return basicsHasData(cv.basics);
  if (section === 'summary') return cv.basics.summary.trim().length > 0;
  return cv[section].length > 0;
}

/**
 * Lựa chọn mặc định ở màn xem lại: file không có mục đó → Bỏ qua; CV hiện tại trống mục đó
 * → Ghi đè; cả hai cùng có → Gộp (không mất dữ liệu cũ).
 */
export function defaultParseChoices(current: Cv, parsed: Cv): Record<ParseSection, ParseChoice> {
  return Object.fromEntries(
    PARSE_SECTIONS.map((section) => {
      if (!parseSectionHasData(parsed, section)) return [section, 'skip'];
      return [section, parseSectionHasData(current, section) ? 'merge' : 'overwrite'];
    }),
  ) as Record<ParseSection, ParseChoice>;
}

function applyBasics(current: Basics, parsed: Basics, choice: ParseChoice): Basics {
  if (choice === 'skip') return current;
  // Ghi đè: giá trị mới thay giá trị cũ; trường file không có thì giữ giá trị cũ.
  // Gộp: chỉ điền vào trường đang trống.
  const take = (oldValue: string, newValue: string) =>
    choice === 'overwrite' ? newValue.trim() || oldValue : oldValue.trim() || newValue;
  const next: Basics = { ...current, location: { ...current.location } };
  for (const field of BASIC_FIELDS) next[field] = take(current[field], parsed[field]);
  next.location.address = take(current.location.address, parsed.location.address);
  next.location.city = take(current.location.city, parsed.location.city);
  next.gender =
    choice === 'overwrite' ? (parsed.gender ?? current.gender) : (current.gender ?? parsed.gender);
  if (choice === 'overwrite' ? parsed.profiles.length > 0 : current.profiles.length === 0) {
    next.profiles = parsed.profiles;
  }
  return next;
}

function mergeList<K extends ListSection>(section: K, current: Cv[K], parsed: Cv[K]): Cv[K] {
  const key = ITEM_KEY[section] as (item: Cv[K][number]) => string;
  const result = [...current] as Cv[K][number][];
  const seen = new Map(result.map((item, index) => [key(item), index]));
  for (const item of parsed) {
    const k = key(item);
    const existing = seen.get(k);
    if (existing !== undefined) {
      // Ngoại ngữ trùng: bổ sung trình độ/chứng chỉ còn trống
      if (section === 'languages') {
        const own = result[existing] as Cv['languages'][number];
        const add = item as Cv['languages'][number];
        result[existing] = {
          ...own,
          fluency: own.fluency ?? add.fluency,
          certificate: own.certificate.trim() || add.certificate,
        } as Cv[K][number];
      }
      continue;
    }
    if (result.length >= LIMITS.items[section]) break;
    seen.set(k, result.length);
    result.push(item);
  }
  return result as Cv[K];
}

export interface ApplyParsedOptions {
  /** Lựa chọn của từng mục; mục không có trong đây được bỏ qua. */
  choices: Partial<Record<ParseSection, ParseChoice>>;
  /** Ngôn ngữ CV sau khi áp dụng. Mặc định: ngôn ngữ nhận diện được (`parsed.language`). */
  language?: Language;
  /**
   * Các giá trị "chưa chắc" bị giữ lại (applied = false) mà người dùng đã tick "Vẫn dùng".
   * Chúng được đưa vào CV mới trước khi áp lựa chọn của mục chứa chúng.
   */
  acceptedUncertain?: ReadonlyArray<{ field: string; value: string }>;
}

/**
 * Trả CV mới (không sửa `current`). Mẫu CV, định hướng và ảnh đại diện của CV hiện tại được giữ.
 * - Thông tin cá nhân: Ghi đè lấy giá trị mới (trường file không có thì giữ cũ); Gộp chỉ điền chỗ trống.
 * - Mục tiêu nghề nghiệp: Ghi đè thay đoạn cũ; Gộp chỉ điền khi đang trống.
 * - Mục danh sách: Ghi đè thay cả danh sách; Gộp thêm phần tử mới, bỏ phần tử trùng.
 */
export function applyParsedCv(current: Cv, parsed: Cv, options: ApplyParsedOptions): Cv {
  let source = parsed;
  for (const { field, value } of options.acceptedUncertain ?? []) {
    source = setAtPath(source, field, value);
  }
  const choice = (section: ParseSection): ParseChoice =>
    parseSectionHasData(source, section) ? (options.choices[section] ?? 'skip') : 'skip';

  const next: Cv = {
    ...current,
    language: options.language ?? parsed.language,
    basics: applyBasics(current.basics, source.basics, choice('basics')),
  };

  const summaryChoice = choice('summary');
  if (
    summaryChoice === 'overwrite' ||
    (summaryChoice === 'merge' && !current.basics.summary.trim())
  ) {
    next.basics = { ...next.basics, summary: source.basics.summary };
  }

  const lists: ListSection[] = [
    'work',
    'education',
    'skills',
    'languages',
    'certificates',
    'awards',
    'projects',
    'activities',
    'interests',
  ];
  for (const section of lists) {
    const c = choice(section);
    if (c === 'overwrite') (next as Record<ListSection, unknown>)[section] = source[section];
    else if (c === 'merge') {
      (next as Record<ListSection, unknown>)[section] = mergeList(
        section,
        current[section],
        source[section],
      );
    }
  }
  return next;
}
