import {
  YEARS_BUCKET_RANGES,
  cvExperience,
  forEachTextField,
  yearsBucket,
  yearsBucketText,
  type Cv,
  type CvExperience,
  type ExperienceSource,
  type Language,
} from '@cv-assist/cv-schema';
import { guardNumbers } from './number-guard.js';

/*
 * Lớp kiểm bằng code cho câu do AI viết có nêu số năm kinh nghiệm (mục tiêu ở /match, /draft,
 * /summary; câu ví dụ ở /review):
 * - số năm kinh nghiệm phải là số CV có (code tính, không để model đoán hay để [X]); CV chỉ có
 *   khoảng tự chọn ("3–5 năm") thì không được nêu một số cụ thể trong khoảng mà người dùng chưa ghi;
 * - không nối "A và B và C" trong cùng một vế câu: đổi thành "A, B và C".
 */

/** Số năm viết theo ngôn ngữ CV: 2,5 (vi) / 2.5 (en). */
export const formatYears = (years: number, language: Language): string =>
  language === 'vi' ? String(years).replace('.', ',') : String(years);

const parseYears = (value: string): number => Number(value.replace(',', '.'));

// Mọi "N năm" / "N years" trong chữ của CV ("2 năm quản lý nhóm", "dự án kéo dài 1,5 năm").
const YEAR_NUMBERS = /(\d+(?:[.,]\d+)?)(?:\s*\+)?\s*(?:năm|years?)(?![\p{L}\d])/giu;

/** Các số năm có căn cứ trong chữ của CV: một câu nêu đúng số này thì code không sửa. */
export function yearNumbersIn(texts: Iterable<string>): Set<number> {
  const result = new Set<number>();
  for (const text of texts) {
    for (const match of text.matchAll(YEAR_NUMBERS)) result.add(parseYears(match[1]!));
  }
  return result;
}

/**
 * Kinh nghiệm đưa cho model và dùng để sửa câu: cùng nguồn với hộp thoại so khớp (`cvExperience`:
 * số tự viết trong mục tiêu → khoảng tự chọn ở định hướng → cộng từ ngày làm việc). Nhận CV đầy đủ
 * hoặc CV rút gọn của /summary. Khoảng ("3–5 năm", "dưới 1 năm", "trên 10 năm") giữ nguyên là
 * khoảng: gợi ý không được chọn một số trong khoảng thay người dùng. Không nêu (null) khi chưa có
 * kinh nghiệm, số năm cộng từ ngày làm việc dưới 1, hoặc chưa rõ.
 */
export const summaryExperience = (cv: ExperienceSource, now?: Date): CvExperience | null => {
  const experience = cvExperience(cv, now);
  if (experience === null) return null;
  if (experience.kind === 'years') return experience.years >= 1 ? experience : null;
  return experience.bucket === 'none' ? null : experience;
};

/**
 * Kinh nghiệm của /draft: chỉ có nhóm năm chọn ở định hướng, nên luôn là một khoảng (null khi chưa có
 * kinh nghiệm). Không bao giờ là số đại diện của nhóm.
 */
export function targetExperience(yearsOfExperience: number | null): CvExperience | null {
  if (yearsOfExperience === null) return null;
  const bucket = yearsBucket(yearsOfExperience);
  return bucket === 'none' ? null : { kind: 'range', bucket };
}

/** Các số "N năm" có trong chữ của CV (không tính định hướng). */
export const cvYearNumbers = (cv: Cv): Set<number> => {
  const texts: string[] = [];
  forEachTextField(cv, (_path, value) => texts.push(value));
  return yearNumbersIn(texts);
};

// Cụm số năm đứng trước "năm kinh nghiệm" / "năm làm việc": một số, một khoảng ("3–5", "3 đến 5")
// hoặc chỗ trống ([X], [số năm]), có thể kèm từ chỉ mức ("hơn", "trên"…) hay "+"; hoặc chỗ trống tự
// mang nghĩa số năm: "[số năm] kinh nghiệm".
const AMOUNT_VI = String.raw`\[[^\]]*\]|\d+(?:[.,]\d+)?`;
const AMOUNT_EN = String.raw`\[[^\]]*\]|\d+(?:\.\d+)?`;
const YEARS_PHRASE: Record<Language, RegExp> = {
  vi: new RegExp(
    String.raw`(?<![\p{L}\d])(?<pre>(?:từ\s+)?(?:(?:hơn|trên|dưới|gần|khoảng|ít\s+nhất|tối\s+thiểu)\s+)?)(?<a>${AMOUNT_VI})(?:\s*(?:[–-]|đến)\s*(?<b>${AMOUNT_VI}))?(?<plus>\s*\+)?\s*năm(?=\s+(?:kinh\s+nghiệm|làm\s+việc))|(?<ph>\[[^\]]*năm[^\]]*\])(?=\s+(?:kinh\s+nghiệm|làm\s+việc))`,
    'giu',
  ),
  en: new RegExp(
    String.raw`(?<![\p{L}\d])(?<pre>(?:(?:more\s+than|over|nearly|almost|about|around|approximately|less\s+than|under|at\s+least)\s+)?)(?<a>${AMOUNT_EN})(?:\s*(?:[–-]|to)\s*(?<b>${AMOUNT_EN}))?(?<plus>\s*\+)?\s*years?(?=\s+of\s+(?:[\w-]+\s+)?(?:experience|work))|(?<ph>\[[^\]]*years?[^\]]*\])(?=\s+of\s+(?:[\w-]+\s+)?(?:experience|work))`,
    'giu',
  ),
};
const OPEN_ENDED_WORDS = new Set(['hơn', 'trên', 'more than', 'over']);
const UNDER_WORDS = new Set(['dưới', 'less than', 'under']);

const amountValue = (amount: string | undefined): number | null =>
  amount === undefined || amount.startsWith('[') ? null : parseYears(amount);

/** Kinh nghiệm viết thành chữ để đặt vào câu: "3 năm", "3–5 năm", "trên 10 năm", "1 year". */
export function experienceText(experience: CvExperience, language: Language): string {
  if (experience.kind === 'range') return yearsBucketText(experience.bucket, language);
  const unit = language === 'vi' ? 'năm' : experience.years === 1 ? 'year' : 'years';
  return `${formatYears(experience.years, language)} ${unit}`;
}

/**
 * Cụm số năm có đúng là khoảng của CV không ("3-5 năm" = "3–5 năm"; "hơn 10 năm" = "trên 10 năm";
 * "dưới 1 năm" = "less than 1 year").
 */
function isSameRange(
  groups: Record<string, string | undefined>,
  experience: Extract<CvExperience, { kind: 'range' }>,
): boolean {
  const { min, max } = YEARS_BUCKET_RANGES[experience.bucket];
  const a = amountValue(groups.a);
  const b = amountValue(groups.b);
  const qualifier = (groups.pre ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (max === null) {
    return a === min && b === null && (OPEN_ENDED_WORDS.has(qualifier) || Boolean(groups.plus));
  }
  if (min === 0 && b === null) return a === max && UNDER_WORDS.has(qualifier);
  return a === min && b === max;
}

export interface FixYearsOptions {
  /** Các số "N năm" CV có ghi (`yearNumbersIn`): câu nêu đúng số này thì giữ. */
  supported?: ReadonlySet<number>;
  /**
   * true (mặc định): cụm số năm đầu tiên là tổng số năm kinh nghiệm (mục tiêu nghề nghiệp).
   * false: mọi cụm chỉ được giữ khi có căn cứ (câu ví dụ cho một dòng kinh nghiệm…).
   */
  firstIsTotal?: boolean;
}

/**
 * Đặt đúng số năm kinh nghiệm của CV (`experience`) vào câu. Cụm "… năm kinh nghiệm / làm việc"
 * ĐẦU TIÊN là tổng số năm (prompt yêu cầu câu đầu nêu số này):
 * - số cụ thể: chỗ trống ("[X] năm", "[số năm] kinh nghiệm") hay số CV không hề ghi ("7 năm") →
 *   số của CV;
 * - khoảng ("3–5 năm"): mọi số cụ thể CV không ghi ("4 năm", "5 năm"), khoảng khác hay chỗ trống →
 *   đúng khoảng của CV. Không bao giờ chọn một số trong khoảng thay người dùng.
 * Các cụm sau thường nói về một mảng ("2 năm kinh nghiệm quản lý"), nên không đổi thành tổng:
 * số CV có ghi "N năm" (`supported`) hay đúng khoảng của CV → giữ; số không có căn cứ → `[X]`;
 * chỗ trống → giữ.
 * `experience` null (chưa rõ): không điền số nào; số không có căn cứ thành `[X]`, chỗ trống giữ.
 */
export function fixYearsOfExperience(
  text: string,
  experience: CvExperience | null,
  language: Language,
  options: FixYearsOptions = {},
): { text: string; fixed: number } {
  const { text: result, fixed } = fixYearsCounted(text, experience, language, options);
  return { text: result, fixed };
}

/** Như `fixYearsOfExperience`, kèm số cụm số năm đã gặp (`phrases`) cho lớp kiểm theo stream. */
function fixYearsCounted(
  text: string,
  experience: CvExperience | null,
  language: Language,
  options: FixYearsOptions,
): { text: string; fixed: number; phrases: number } {
  const supported = options.supported ?? new Set<number>();
  const total =
    experience === null || (experience.kind === 'range' && experience.bucket === 'none')
      ? null
      : experienceText(experience, language);
  const unknown = `[X] ${language === 'vi' ? 'năm' : 'years'}`;
  let fixed = 0;
  let phrases = 0;
  let first = options.firstIsTotal ?? true;
  const result = text.replace(YEARS_PHRASE[language], (match: string, ...rest: unknown[]) => {
    const groups = rest.at(-1) as Record<string, string | undefined>;
    phrases += 1;
    const isFirst = first;
    first = false;
    const pre = groups.pre ?? '';
    const a = amountValue(groups.a);
    const b = amountValue(groups.b);
    const isRange = groups.b !== undefined;
    const placeholderOnly = groups.ph !== undefined || (a === null && (!isRange || b === null));
    const backed =
      !placeholderOnly &&
      a !== null &&
      supported.has(a) &&
      (!isRange || (b !== null && supported.has(b)));
    // Đúng khoảng của CV, chỉ khác cách viết ("3-5", "từ 3 đến 5", "hơn 10"): viết lại cho thống nhất
    // (lớp chặn số cần đúng một cách viết để che), không tính là một lần sửa
    if (experience?.kind === 'range' && total !== null && isSameRange(groups, experience)) {
      return total;
    }
    let next: string;
    if (experience?.kind === 'years' && !isRange && a === experience.years && total !== null) {
      next = `${pre}${total}`;
    } else if (backed) {
      return match;
    } else if (placeholderOnly) {
      if (!isFirst || total === null) return match;
      next = experience?.kind === 'years' && !isRange ? `${pre}${total}` : total;
    } else if (isFirst && total !== null) {
      next = experience?.kind === 'years' && !isRange ? `${pre}${total}` : total;
    } else {
      next = isRange ? unknown : `${pre}${unknown}`;
    }
    if (match === next) return match;
    fixed += 1;
    return next;
  });
  return { text: result, fixed, phrases };
}

// Ranh giới câu trong chữ đang stream: dấu kết câu rồi khoảng trắng, hoặc xuống dòng ("Next.js",
// "4.5 năm" không phải ranh giới).
const SENTENCE_BOUNDARY = /[.!?…]+\s+|\n+/gu;
// Chỗ có thể bắt đầu một cụm số năm: chữ số hoặc chỗ trống "[…]".
const YEARS_START = /[\d[]/u;
// Giữ lại các từ cuối chưa gửi: từ chỉ mức đứng trước số có tối đa 3 từ ("từ ít nhất 3 năm").
const TRAILING_WORDS = /(?:\S+\s+){0,3}\S*$/u;

/**
 * Lớp kiểm số năm (`fixYearsOfExperience`) cho chữ trả theo stream (/summary). Không sửa được chữ đã
 * gửi, nên giữ lại phần có thể thuộc một cụm số năm cho tới khi chắc chắn:
 * - câu đang viết chưa có chữ số hay "[": gửi ngay, chỉ giữ 3 từ cuối và từ đang viết dở (có thể là
 *   "hơn", "ít nhất" đứng trước số);
 * - câu đang viết có chữ số hoặc "[": giữ phần còn lại của câu tới dấu kết câu, rồi sửa cả đoạn.
 * Mỗi đoạn gửi đi được sửa một lần; không cụm nào nằm vắt qua hai đoạn, nên ghép các đoạn đã sửa
 * bằng đúng kết quả sửa cả bài. Cụm đầu tiên của cả bài là tổng số năm, như `fixYearsOfExperience`.
 */
export function createYearsStreamGuard(
  experience: CvExperience | null,
  language: Language,
  options: Pick<FixYearsOptions, 'supported'> = {},
) {
  let raw = '';
  let sent = 0; // vị trí trong `raw` đã sửa và gửi đi
  let seenPhrase = false;
  let fixed = 0;

  const flush = (end: number): string => {
    if (end <= sent) return '';
    const part = fixYearsCounted(raw.slice(sent, end), experience, language, {
      ...options,
      firstIsTotal: !seenPhrase,
    });
    if (part.phrases > 0) seenPhrase = true;
    fixed += part.fixed;
    sent = end;
    return part.text;
  };

  /** Vị trí an toàn để gửi tới đó: không cụm số năm nào có thể bắt đầu trước nó mà kết thúc sau nó. */
  const safePoint = (): number => {
    let sentenceStart = sent;
    for (const match of raw.slice(sent).matchAll(SENTENCE_BOUNDARY)) {
      sentenceStart = sent + match.index + match[0].length;
    }
    const sentence = raw.slice(sentenceStart);
    if (YEARS_START.test(sentence)) return sentenceStart;
    return sentenceStart + TRAILING_WORDS.exec(sentence)!.index;
  };

  return {
    /** Nhận thêm chữ từ model; trả phần chữ (đã sửa) gửi được ngay, có thể rỗng. */
    push(text: string): string {
      raw += text;
      return flush(safePoint());
    },
    /** Model viết xong: trả phần chữ còn giữ (đã sửa) và tổng số cụm đã sửa. */
    end(): { text: string; fixed: number } {
      const text = flush(raw.length);
      return { text, fixed };
    },
  };
}

// Ký tự riêng (vùng dùng riêng của Unicode) che khoảng năm trong lúc chặn số.
const RANGE_MASK = '\uE000';

/**
 * Sửa số năm kinh nghiệm (`fixYearsOfExperience`) rồi chặn số bịa (`guardNumbers`). Khoảng năm của
 * CV ("3–5 năm") được che trong lúc chặn số: hai số của khoảng không thành [X], nhưng cũng không trở
 * thành số "có căn cứ" ở chỗ khác trong câu.
 */
export function guardYearsAndNumbers(
  text: string,
  context: {
    allowedNumbers: ReadonlySet<string>;
    experience: CvExperience | null;
    language: Language;
  } & FixYearsOptions,
): { text: string; replacedNumbers: number; fixedYears: number } {
  const clean = text.replaceAll(RANGE_MASK, '');
  const years = fixYearsOfExperience(clean, context.experience, context.language, context);
  const range =
    context.experience?.kind === 'range'
      ? experienceText(context.experience, context.language)
      : '';
  const masked = range ? years.text.split(range).join(RANGE_MASK) : years.text;
  const guarded = guardNumbers(masked, context.allowedNumbers);
  return {
    text: range ? guarded.text.split(RANGE_MASK).join(range) : guarded.text,
    replacedNumbers: guarded.replaced,
    fixedYears: years.fixed,
  };
}

const CONJUNCTION: Record<Language, RegExp> = {
  vi: /\s+và\s+/giu,
  en: /\s+and\s+/giu,
};

// Ranh giới vế câu: dấu câu đứng trước khoảng trắng hoặc cuối chuỗi ("Next.js", "4,2" không cắt), xuống dòng.
const CLAUSE_BOUNDARY = /([,;:.!?]+(?=\s|$)|\n)/u;

/**
 * "React và TypeScript và Git" → "React, TypeScript và Git": trong một vế câu chỉ giữ lại "và" /
 * "and" cuối, các chỗ nối trước đó thành dấu phẩy. Hai "và" ở hai vế khác nhau (cách bởi dấu phẩy)
 * là câu bình thường, không đổi.
 */
export function joinChainedConjunctions(
  text: string,
  language: Language,
): { text: string; fixed: number } {
  let fixed = 0;
  const parts = text.split(CLAUSE_BOUNDARY).map((part, index) => {
    if (index % 2 === 1) return part; // dấu câu / xuống dòng
    const matches = [...part.matchAll(CONJUNCTION[language])];
    if (matches.length < 2) return part;
    const lastIndex = matches.at(-1)!.index;
    fixed += matches.length - 1;
    return part.replace(CONJUNCTION[language], (match, offset: number) =>
      offset === lastIndex ? match : ', ',
    );
  });
  return { text: parts.join(''), fixed };
}
