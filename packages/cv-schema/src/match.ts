import {
  EDUCATION_LEVELS,
  EDUCATION_LEVEL_LABELS,
  MATCH_GROUPS,
  MATCH_WEIGHTS,
  type EducationLevel,
  type ExcludedCategory,
  type JobRequirements,
  type JobSkill,
  type MatchGroup,
  type MatchGroupId,
  type MatchKeyword,
  type MatchResult,
  type MatchSuggestion,
} from './api/match.js';
import type { Cv } from './cv.js';
import { SKILL_CATEGORIES } from './enums.js';
import {
  YEARS_BUCKET_RANGES,
  yearsBucket,
  yearsBucketText,
  type YearsBucket,
} from './experience.js';
import { setAtPath } from './field-path.js';
import { findCommonLanguage } from './language-names.js';
import { containsTokens, foldText, matchTokens, skillMatchKey } from './skill-match.js';
import { forEachTextField } from './text-fields.js';

/*
 * So CV với yêu cầu của tin tuyển dụng BẰNG CODE (AI không chấm). Chạy được trên trình duyệt
 * (tính lại khi người dùng sửa CV) và ở api. Xem PLAN.md, Phase 6.
 */

// ---- Yêu cầu không công bằng (tuổi, giới tính, ngoại hình, hôn nhân) ---------------------------

/** Mẫu trên chữ đã bỏ dấu, chữ thường (foldText). Thứ tự = thứ tự ưu tiên khi một đoạn khớp nhiều loại. */
const UNFAIR_PATTERNS: ReadonlyArray<readonly [ExcludedCategory, RegExp]> = [
  [
    'gender',
    /\bgioi tinh\b|\b(?:chi tuyen|uu tien|ung vien|yeu cau|tuyen|can)\s+(?:nam|nu)\b|\bnam\s*\/\s*nu\b|\bnu\s*\/\s*nam\b|\b(?:nam|nu) gioi\b|^(?:nam|nu)$|\b(?:male|female|gender)\b|\b(?:men|women) only\b/,
  ],
  [
    'age',
    /\d{2}\s*tuoi\b|\btuoi\s*[:-]?\s*(?:tu\s*)?\d{2}|\btuoi\s+(?:tu|duoi|tren|khong qua|toi da|toi thieu)\b|\bdo tuoi\b|\bgioi han tuoi\b|\baged?\s+(?:\d|between|from|under|over|below|above|limit|range|requirement)|\byears?\s+old\b|\byears?\s+of\s+age\b/,
  ],
  [
    'appearance',
    /\bngoai hinh\b|\bua nhin\b|\bchieu cao\b|\bcan nang\b|\b1m\s?\d{1,2}\b|\bcao\s+(?:tu|tren|toi thieu)\s*1\b|\b(?:appearance|good[- ]looking|attractive|height|weight)\b/,
  ],
  [
    'marital',
    /\bdoc than\b|\b(?:chua|da)\s+(?:lap gia dinh|ket hon|co gia dinh)\b|\bhon nhan\b|\bmarital\b|\b(?:un)?married\b|\bsingle\s+(?:status|only|candidates?)\b/,
  ],
];

/** Loại yêu cầu không công bằng của một đoạn chữ ngắn; null nếu không phải. */
export function unfairCategory(text: string): ExcludedCategory | null {
  const folded = foldText(text).replace(/^[\s\-•*+–·]+/, '');
  for (const [category, pattern] of UNFAIR_PATTERNS) if (pattern.test(folded)) return category;
  return null;
}

/**
 * Quét nội dung tin tuyển dụng (theo dòng, câu, dấu phẩy) tìm yêu cầu về tuổi, giới tính,
 * ngoại hình, tình trạng hôn nhân. Các yêu cầu này KHÔNG được dùng để so khớp.
 */
export function findUnfairRequirements(
  jobText: string,
): Array<{ category: ExcludedCategory; text: string }> {
  const found: Array<{ category: ExcludedCategory; text: string }> = [];
  const seen = new Set<string>();
  for (const piece of jobText.split(/\n|;|,|(?<=[.!?])\s+/)) {
    const text = piece
      .replace(/^[\s\-•*+–·]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text || text.length > 200) continue;
    const category = unfairCategory(text);
    const key = `${category}|${foldText(text)}`;
    if (!category || seen.has(key)) continue;
    seen.add(key);
    found.push({ category, text });
  }
  return found;
}

/**
 * Chuyển các mục mang yêu cầu không công bằng (model lỡ xếp vào kỹ năng, học vấn, ngoại ngữ…)
 * sang `excluded`, gộp với phần code quét được từ nội dung tin. Không mục nào trong `excluded`
 * được dùng để so khớp.
 */
export function separateUnfairRequirements(
  requirements: JobRequirements,
  jobText = '',
): JobRequirements {
  const excluded = [...requirements.excluded];
  const moved = (text: string) => {
    const category = unfairCategory(text);
    if (category) excluded.push({ category, text: text.slice(0, 200) });
    return category !== null;
  };
  const keepSkill = (skill: JobSkill) =>
    !moved(skill.name) && !skill.aliases.some((alias) => unfairCategory(alias));
  const next: JobRequirements = {
    ...requirements,
    requiredSkills: requirements.requiredSkills.filter(keepSkill),
    preferredSkills: requirements.preferredSkills.filter(keepSkill),
    education: {
      ...requirements.education,
      fields: requirements.education.fields.filter((field) => !moved(field)),
    },
    languages: requirements.languages.filter((l) => !moved(`${l.language} ${l.level}`)),
  };
  excluded.push(...findUnfairRequirements(jobText));
  // Bỏ trùng; một dòng gồm nhiều yêu cầu ("Nam, dưới 30 tuổi, chưa lập gia đình") đã được tách thành
  // từng phần (mỗi phần một loại) thì chỉ giữ các phần
  const seen = new Set<string>();
  const unique = excluded
    .map((item) => ({ ...item, text: item.text.replace(/[\s.;,]+$/, '').trim() }))
    .filter((item) => {
      const key = foldText(item.text);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const tokens = unique.map((item) => matchTokens(item.text));
  next.excluded = unique
    .filter((_, i) =>
      tokens.every(
        (other, j) =>
          j === i || other.length >= tokens[i]!.length || !containsTokens(tokens[i]!, other),
      ),
    )
    .slice(0, 10);
  return next;
}

// ---- Tìm từ khóa trong CV ---------------------------------------------------------------------

/** Trường thông tin cá nhân: không dùng để so khớp. */
const PERSONAL = /^basics\.(?!label$|summary$)/;

interface CvIndex {
  skills: Array<{ path: string; key: string }>;
  fields: Array<{ path: string; tokens: string[] }>;
}

function indexCv(cv: Cv): CvIndex {
  const skills = cv.skills
    .map((skill, index) => ({ path: `skills.${index}.name`, key: skillMatchKey(skill.name) }))
    .filter((skill) => skill.key);
  const fields: CvIndex['fields'] = [];
  forEachTextField(cv, (path, value) => {
    if (PERSONAL.test(path) || /\.(?:startDate|endDate|url)$/.test(path) || !value.trim()) return;
    fields.push({ path, tokens: matchTokens(value) });
  });
  // Mục Kỹ năng trước, rồi theo thứ tự trong CV
  fields.sort(
    (a, b) => Number(!a.path.startsWith('skills.')) - Number(!b.path.startsWith('skills.')),
  );
  return { skills, fields };
}

/** Ô đầu tiên của CV có từ khóa (hoặc một tên tương đương); null nếu không có. */
function locateKeyword(names: readonly string[], index: CvIndex): string | null {
  const keys = [...new Set(names.map(skillMatchKey).filter(Boolean))];
  for (const key of keys) {
    const skill = index.skills.find((s) => s.key === key);
    if (skill) return skill.path;
  }
  for (const key of keys) {
    const tokens = key.split(' ');
    // Từ khóa quá ngắn ("C", "R", "Go") chỉ khớp đúng tên kỹ năng, không tìm trong câu chữ
    if (tokens.length === 1 && (tokens[0]?.length ?? 0) <= 2) continue;
    const field = index.fields.find((f) => containsTokens(f.tokens, tokens));
    if (field) return field.path;
  }
  return null;
}

// ---- Số năm kinh nghiệm ----------------------------------------------------------------------

function monthIndex(value: string, end: boolean): number | null {
  const match = /^(\d{4})(?:-(\d{2}))?/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : end ? 12 : 1;
  return year * 12 + (month - 1);
}

/** Ngày của một mục Kinh nghiệm: đủ để cộng số năm làm việc (CV đầy đủ hay CV rút gọn đều có). */
export interface WorkDates {
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

/**
 * Tổng số năm làm việc theo mục Kinh nghiệm (gộp các khoảng chồng nhau), làm tròn 0,5 năm.
 * null nếu không có kinh nghiệm nào có ngày bắt đầu.
 */
export function workYears(
  cv: { readonly work: readonly WorkDates[] },
  now: Date = new Date(),
): number | null {
  const current = now.getFullYear() * 12 + now.getMonth();
  const ranges = cv.work
    .map((w) => {
      const start = monthIndex(w.startDate, false);
      const end = w.isCurrent ? current : monthIndex(w.endDate, true);
      return start === null || end === null || end < start ? null : ([start, end + 1] as const);
    })
    .filter((r): r is readonly [number, number] => r !== null)
    .sort((a, b) => a[0] - b[0]);
  if (ranges.length === 0) return null;
  let months = 0;
  let [from, to] = ranges[0]!;
  for (const [start, end] of ranges.slice(1)) {
    if (start <= to) to = Math.max(to, end);
    else {
      months += to - from;
      [from, to] = [start, end];
    }
  }
  months += to - from;
  return Math.round((months / 12) * 2) / 2;
}

// Số (không phải chỗ trống) người dùng tự viết trước "năm kinh nghiệm" / "years of experience".
const STATED_YEARS = [
  /(\d+(?:[.,]\d+)?)(?:\s*\+)?\s*năm\s+(?:kinh\s+nghiệm|làm\s+việc)/iu,
  /(\d+(?:\.\d+)?)(?:\s*\+)?\s*years?\s+of\s+(?:[\w-]+\s+)?(?:experience|work)/iu,
];

/**
 * Số năm kinh nghiệm một đoạn chữ tự ghi: "Lập trình viên với 3 năm kinh nghiệm…" → 3,
 * "5+ years of experience" → 5. Lấy số đứng đầu; không có (hoặc chỉ có chỗ trống `[X]`) thì null.
 */
export function statedYearsOfExperience(text: string): number | null {
  const first = STATED_YEARS.map((pattern) => pattern.exec(text))
    .filter((match) => match !== null)
    .sort((a, b) => a.index - b.index)[0];
  if (!first) return null;
  const years = Number(first[1]!.replace(',', '.'));
  return Number.isFinite(years) && years > 0 && years <= 60 ? years : null;
}

/**
 * Kinh nghiệm của CV: một số năm cụ thể, hoặc chỉ một khoảng (nhóm chọn ở định hướng).
 * - `years`: số người dùng tự viết trong mục tiêu (`source: 'summary'`) hoặc cộng từ ngày làm việc
 *   (`source: 'work'`);
 * - `range`: chỉ biết nhóm, ví dụ "3–5 năm". Không bao giờ coi một số trong khoảng là số thật.
 */
export type CvExperience =
  | { kind: 'years'; years: number; source: 'summary' | 'work' }
  | { kind: 'range'; bucket: YearsBucket };

/** Phần CV cần để biết kinh nghiệm: CV đầy đủ (`Cv`) hoặc CV rút gọn của /summary (`CvCompact`). */
export type ExperienceSource = {
  readonly target: { readonly yearsOfExperience: number | null };
  readonly work: readonly WorkDates[];
} & ({ readonly basics: { readonly summary: string } } | { readonly summary: string });

/**
 * Kinh nghiệm của CV, theo thứ tự:
 * 1. số người dùng tự viết trong mục tiêu nghề nghiệp ("… với 3 năm kinh nghiệm …");
 * 2. khoảng tự chọn ở định hướng (`target.yearsOfExperience` được hiểu theo nhóm: "3–5 năm" lưu là
 *    3, nên chỉ biết khoảng 3–5, không biết số cụ thể);
 * 3. cộng từ ngày làm việc ở mục Kinh nghiệm.
 */
export function cvExperience(cv: ExperienceSource, now: Date = new Date()): CvExperience | null {
  const stated = statedYearsOfExperience('basics' in cv ? cv.basics.summary : cv.summary);
  if (stated !== null) return { kind: 'years', years: stated, source: 'summary' };
  const target = cv.target.yearsOfExperience;
  if (target !== null) return { kind: 'range', bucket: yearsBucket(target) };
  const work = workYears(cv, now);
  return work === null ? null : { kind: 'years', years: work, source: 'work' };
}

/**
 * Tỉ lệ đạt yêu cầu số năm. Một khoảng chỉ được tính theo cận dưới (phần chắc chắn có): "3–5 năm"
 * so với yêu cầu 4 năm là 3/4. Người dùng ghi rõ số năm trong mục tiêu thì so bằng số đó.
 */
export function experienceRatio(experience: CvExperience | null, minYears: number): number {
  if (minYears <= 0 || experience === null) return 0;
  const years =
    experience.kind === 'years' ? experience.years : YEARS_BUCKET_RANGES[experience.bucket].min;
  return Math.min(1, years / minYears);
}

// ---- Học vấn ---------------------------------------------------------------------------------

const LEVEL_PATTERNS: ReadonlyArray<readonly [EducationLevel, RegExp]> = [
  ['doctorate', /\btien si\b|\bph\.?d\b|\bdoctor(?:ate)?\b/],
  ['master', /\bthac si\b|\bmaster|\bmba\b|\bm\.?sc\b/],
  ['bachelor', /\bcu nhan\b|\bky su\b|\bdai hoc\b|\bbachelor|\bb\.?sc\b|\bengineer|\buniversity\b/],
  ['college', /\bcao dang\b|\bcollege\b|\bassociate\b/],
  ['vocational', /\btrung cap\b|\bvocational\b/],
];

/** Bậc học nhận ra từ một đoạn chữ ("Cử nhân Kế toán" → bachelor); null nếu không rõ. */
export function educationLevelOf(text: string): EducationLevel | null {
  const folded = foldText(text);
  for (const [level, pattern] of LEVEL_PATTERNS) if (pattern.test(folded)) return level;
  return null;
}

const levelRank = (level: EducationLevel) => EDUCATION_LEVELS.indexOf(level);

/** Bậc học cao nhất trong CV (theo bậc học; trống thì đoán theo tên trường). */
export function highestEducationLevel(cv: Cv): EducationLevel | null {
  let best: EducationLevel | null = null;
  for (const e of cv.education) {
    const level = educationLevelOf(e.studyType) ?? educationLevelOf(e.institution);
    if (level && (best === null || levelRank(level) > levelRank(best))) best = level;
  }
  return best;
}

// ---- So khớp ---------------------------------------------------------------------------------

const yearsText = (years: number) => String(years).replace('.', ',');
/** Tên các ngoại ngữ (vi, en) để tìm trong chữ của CV ("Tiếng Anh giao tiếp", "English"). */
function languageNames(name: string): string[] {
  const common = findCommonLanguage(name);
  return common ? [common.name.vi, common.name.en] : [name];
}

/**
 * So CV với yêu cầu của tin tuyển dụng. Chỉ đọc nội dung CV (không đọc tuổi, giới tính, ảnh);
 * `requirements.excluded` không bao giờ được dùng.
 */
export function matchCv(
  cv: Cv,
  requirements: JobRequirements,
  options: { now?: Date } = {},
): MatchResult {
  const index = indexCv(cv);
  const keywords: MatchKeyword[] = [];
  const groups: MatchGroup[] = [];

  for (const id of ['requiredSkills', 'preferredSkills'] as const) {
    const items = requirements[id];
    let matched = 0;
    for (const skill of items) {
      const field = locateKeyword([skill.name, ...skill.aliases], index);
      if (field) matched += 1;
      keywords.push({
        name: skill.name,
        group: id,
        matched: field !== null,
        ...(field ? { field } : {}),
      });
    }
    groups.push({
      id,
      applicable: items.length > 0,
      ratio: items.length ? matched / items.length : 0,
      detail: items.length ? `${matched}/${items.length} kỹ năng` : 'Tin không nêu',
    });
  }

  // Số năm kinh nghiệm: số tự viết trong mục tiêu, rồi khoảng tự chọn ở định hướng, rồi cộng từ
  // ngày làm việc. Khoảng tính theo cận dưới; yêu cầu nằm trong khoảng thì nhắc ghi rõ số năm.
  const experience = cvExperience(cv, options.now);
  const minYears = requirements.minYearsOfExperience;
  let cvYearsDetail = 'chưa rõ';
  let hint = '';
  if (experience?.kind === 'years') cvYearsDetail = `${yearsText(experience.years)} năm`;
  if (experience?.kind === 'range') {
    const { min, max } = YEARS_BUCKET_RANGES[experience.bucket];
    cvYearsDetail = yearsBucketText(experience.bucket, 'vi');
    if (min < minYears && (max === null || minYears <= max)) {
      hint = ' · Ghi rõ số năm vào mục tiêu để so chính xác';
    }
  }
  groups.push({
    id: 'experience',
    applicable: minYears > 0,
    ratio: experienceRatio(experience, minYears),
    detail:
      minYears > 0
        ? `CV: ${cvYearsDetail} · Yêu cầu: ${yearsText(minYears)} năm${hint}`
        : 'Tin không nêu',
  });

  // Học vấn: bậc học (CV ≥ yêu cầu) và chuyên ngành (nếu tin có nêu)
  const { level, fields } = requirements.education;
  const cvLevel = highestEducationLevel(cv);
  const parts: number[] = [];
  if (level !== 'none') {
    parts.push(cvLevel !== null && levelRank(cvLevel) >= levelRank(level) ? 1 : 0);
  }
  if (fields.length > 0) {
    const areas = cv.education.map((e) => matchTokens(`${e.area} ${e.studyType}`));
    const fieldMatched = fields.some((field) => {
      const tokens = matchTokens(skillMatchKey(field));
      return areas.some((area) => containsTokens(area, tokens));
    });
    parts.push(fieldMatched ? 1 : 0);
  }
  const required = [level !== 'none' ? EDUCATION_LEVEL_LABELS[level] : '', fields.join(', ')]
    .filter(Boolean)
    .join(', ngành ');
  groups.push({
    id: 'education',
    applicable: parts.length > 0,
    ratio: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0,
    detail: parts.length
      ? `CV: ${cvLevel ? EDUCATION_LEVEL_LABELS[cvLevel] : 'chưa rõ'} · Yêu cầu: ${required}`
      : 'Tin không nêu',
  });

  // Ngoại ngữ: có hay không (trình độ để người dùng tự so)
  let languagesMatched = 0;
  for (const required of requirements.languages) {
    const common = findCommonLanguage(required.language);
    let field: string | null = null;
    const cvIndex = cv.languages.findIndex((l) =>
      common
        ? findCommonLanguage(l.language)?.id === common.id
        : foldText(l.language) === foldText(required.language),
    );
    if (cvIndex >= 0) field = `languages.${cvIndex}.language`;
    else field = locateKeyword(languageNames(required.language), index);
    if (field) languagesMatched += 1;
    keywords.push({
      name: required.level ? `${required.language} (${required.level})` : required.language,
      group: 'languages',
      matched: field !== null,
      ...(field ? { field } : {}),
    });
  }
  groups.push({
    id: 'languages',
    applicable: requirements.languages.length > 0,
    ratio: requirements.languages.length ? languagesMatched / requirements.languages.length : 0,
    detail: requirements.languages.length
      ? `${languagesMatched}/${requirements.languages.length} ngoại ngữ`
      : 'Tin không nêu',
  });

  const ordered = MATCH_GROUPS.map((id) => groups.find((g) => g.id === id)!);
  const applicable = ordered.filter((g) => g.applicable);
  const totalWeight = applicable.reduce((sum, g) => sum + MATCH_WEIGHTS[g.id], 0);
  const score = totalWeight
    ? Math.round(
        (applicable.reduce((sum, g) => sum + MATCH_WEIGHTS[g.id] * g.ratio, 0) / totalWeight) * 100,
      )
    : null;
  return {
    score,
    groups: ordered,
    keywords,
    cvYears: experience?.kind === 'years' ? experience.years : null,
    cvYearsRange:
      experience?.kind === 'range'
        ? { bucket: experience.bucket, ...YEARS_BUCKET_RANGES[experience.bucket] }
        : null,
  };
}

/** Nhóm có tên này của kết quả so khớp. */
export const matchGroup = (result: MatchResult, id: MatchGroupId): MatchGroup =>
  result.groups.find((g) => g.id === id)!;

// ---- Gợi ý chỉnh sửa bằng code ----------------------------------------------------------------

const listPreview = (names: readonly string[]) =>
  names.length > 8 ? `${names.slice(0, 8).join(', ')}…` : names.join(', ');

/**
 * Gợi ý bằng code (không gọi AI):
 * - đưa các kỹ năng đã khớp lên đầu NHÓM của chúng (CV hiển thị kỹ năng theo nhóm: chuyên môn, công
 *   cụ, kỹ năng mềm, khác); chỉ đổi thứ tự, KHÔNG thêm kỹ năng;
 * - đổi chức danh thành tên vị trí của tin (khi khác).
 */
export function codeMatchSuggestions(
  cv: Cv,
  requirements: JobRequirements,
  result: MatchResult,
): MatchSuggestion[] {
  const suggestions: MatchSuggestion[] = [];
  const matchedIndexes = new Set(
    result.keywords
      .filter((k) => k.group !== 'languages' && k.field?.startsWith('skills.'))
      .map((k) => Number(k.field!.split('.')[1]))
      .filter((i) => Number.isInteger(i) && cv.skills[i]),
  );
  if (matchedIndexes.size > 0) {
    // Thứ tự hiển thị hiện tại (theo nhóm) và thứ tự đề xuất (trong mỗi nhóm: đã khớp trước)
    const byCategory = (indexes: number[]) =>
      SKILL_CATEGORIES.flatMap((category) =>
        indexes.filter((i) => cv.skills[i]!.category === category),
      );
    const all = cv.skills.map((_, i) => i);
    const current = byCategory(all);
    const order = SKILL_CATEGORIES.flatMap((category) => {
      const inGroup = all.filter((i) => cv.skills[i]!.category === category);
      return [
        ...inGroup.filter((i) => matchedIndexes.has(i)),
        ...inGroup.filter((i) => !matchedIndexes.has(i)),
      ];
    });
    const moved = order.filter((value, position) => value !== current[position]);
    if (moved.length > 0) {
      const names = (indexes: number[]) => indexes.map((i) => cv.skills[i]!.name);
      const count = order.filter((i, position) => matchedIndexes.has(i) && i !== current[position]);
      suggestions.push({
        id: 'skills-order',
        kind: 'reorder-skills',
        field: 'skills',
        title: `Đưa ${count.length} kỹ năng phù hợp lên đầu nhóm của chúng`,
        message:
          'Nhà tuyển dụng thường chỉ đọc lướt vài kỹ năng đầu mỗi nhóm. Gợi ý này chỉ đổi thứ tự, không thêm kỹ năng mới.',
        order: order.map((i) => cv.skills[i]!.id),
        before: listPreview(names(current)),
        after: listPreview(names(order)),
      });
    }
  }
  const title = requirements.jobTitle.trim();
  if (title && foldText(title) !== foldText(cv.basics.label)) {
    suggestions.push({
      id: 'label',
      kind: 'set-field',
      field: 'basics.label',
      title: `Đổi chức danh thành “${title}”`,
      message:
        'Chức danh trùng tên vị trí giúp CV dễ được tìm thấy và đọc đúng hướng. Chỉ dùng nếu bạn ứng tuyển đúng vị trí này.',
      before: cv.basics.label,
      after: title,
    });
  }
  return suggestions;
}

/** Áp một gợi ý (khi người dùng bấm Dùng). Đổi thứ tự kỹ năng không bao giờ thêm hay bớt kỹ năng. */
export function applyMatchSuggestion(cv: Cv, suggestion: MatchSuggestion): Cv {
  if (suggestion.kind === 'reorder-skills') {
    const byId = new Map(cv.skills.map((s) => [s.id, s]));
    const ordered = suggestion.order.map((id) => byId.get(id)).filter((s) => s !== undefined);
    const rest = cv.skills.filter((s) => !suggestion.order.includes(s.id));
    return { ...cv, skills: [...ordered, ...rest] };
  }
  return setAtPath(cv, suggestion.field, suggestion.after);
}
