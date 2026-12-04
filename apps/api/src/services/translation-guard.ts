import {
  cleanText,
  clearTextLanguage,
  type Cv,
  type Language,
  type TranslatableField,
} from '@cv-assist/cv-schema';

/*
 * Kiểm bản dịch từng ô của /translate-cv (bằng code, không chỉ dựa vào prompt).
 * Ô nào không qua kiểm tra thì GIỮ BẢN GỐC (status "kept") kèm lý do; không sửa nửa vời.
 * - Số: tập các con số (kể cả số trong "HTML5", "Q4", ngày tháng) phải y như bản gốc. So theo chữ số,
 *   bỏ dấu phân cách để "1.500" (vi) = "1,500" (en), "4,2" = "4.2".
 * - Placeholder: số chỗ "[ ]" phải như bản gốc (chữ bên trong được dịch).
 * - Tên riêng / thuật ngữ: tên công ty, trường, tổ chức, đơn vị cấp trong CV; kỹ năng loại công cụ;
 *   từ kỹ thuật dạng "C#", "C++", ".NET", "Node.js", "PowerPoint", "iOS". Có trong bản gốc thì phải
 *   còn nguyên trong bản dịch.
 * - Độ dài: rỗng, dài/ngắn bất thường hoặc vượt giới hạn của ô thì giữ bản gốc.
 */

const DIGITS = /\d+(?:[.,]\d+)*/g;
const PLACEHOLDER = /\[[^\]\n]+\]/g;
/** Từ viết hoa giữa chữ: PowerPoint, JavaScript, MySQL, iOS, GitHub. */
const CAMEL_CASE = /(?<![\p{L}\p{N}])[A-Za-z0-9]*[a-z][A-Z][A-Za-z0-9]*(?![\p{L}\p{N}])/gu;
/** Từ kỹ thuật có ký tự đặc biệt: C#, C++, F#, .NET, ASP.NET, Node.js, Vue.js, Socket.io. */
const TECH_TOKEN =
  /(?<![\p{L}\p{N}])(?:[A-Za-z][A-Za-z0-9]*[#+]+|(?:[A-Za-z][A-Za-z0-9]*)?\.(?:NET|js|ts|io|py))(?![\p{L}\p{N}#+])/gu;

const MAX_TERMS = 40;
const MAX_TERM_LENGTH = 80;

const canonicalNumber = (token: string) => token.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');

/** Các con số của đoạn văn (dạng chuẩn, đã sắp xếp) để so như một tập có lặp. */
export function numberSignature(text: string): string {
  return [...text.matchAll(DIGITS)]
    .map((match) => canonicalNumber(match[0]))
    .sort()
    .join(' ');
}

export const placeholderCount = (text: string): number => text.match(PLACEHOLDER)?.length ?? 0;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const squash = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Đoạn văn có chứa nguyên cụm `term` (không phân biệt hoa thường, không dính vào chữ khác). */
export function containsTerm(text: string, term: string): boolean {
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(squash(term))}(?![\\p{L}\\p{N}])`,
    'iu',
  );
  return pattern.test(squash(text));
}

/** Từ kỹ thuật (C#, .NET, PowerPoint…) xuất hiện trong đoạn văn. */
export function technicalTokens(text: string): string[] {
  return [...text.matchAll(CAMEL_CASE), ...text.matchAll(TECH_TOKEN)].map((m) => m[0]);
}

/**
 * Tên riêng, thuật ngữ phải giữ nguyên khi dịch: chỉ lấy những tên thật sự xuất hiện trong các ô gửi
 * đi dịch (để danh sách gửi cho model ngắn và không lộ thêm dữ liệu).
 */
export function collectProtectedTerms(cv: Cv, fields: readonly TranslatableField[]): string[] {
  const names = [
    ...cv.work.map((w) => w.name),
    ...cv.education.map((e) => e.institution),
    ...cv.activities.map((a) => a.organization),
    ...cv.projects.map((p) => p.entity),
    ...cv.certificates.map((c) => c.issuer),
    ...cv.awards.map((a) => a.awarder),
    ...cv.skills.filter((s) => s.category === 'tools').map((s) => s.name),
  ];
  const texts = fields.map((f) => f.text);
  const terms = new Map<string, string>();
  const add = (raw: string) => {
    const term = squash(raw);
    if (term.length < 2 || term.length > MAX_TERM_LENGTH || terms.size >= MAX_TERMS) return;
    const key = term.toLowerCase();
    if (!terms.has(key)) terms.set(key, term);
  };
  for (const name of names) {
    if (texts.some((text) => containsTerm(text, name))) add(name);
  }
  for (const text of texts) technicalTokens(text).forEach(add);
  return [...terms.values()];
}

/** Chữ cái chỉ tiếng Việt có (ô ngắn mà clearTextLanguage chưa đoán được ngôn ngữ). */
const VIETNAMESE_LETTER = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu;

/** Ngôn ngữ rõ ràng của ô gốc; ô ngắn chưa rõ mà có chữ cái riêng của tiếng Việt thì là tiếng Việt. */
export const sourceLanguage = (text: string): Language | null =>
  clearTextLanguage(text) ?? (VIETNAMESE_LETTER.test(text) ? 'vi' : null);

export const TRANSLATION_KEPT_REASONS = {
  missing: 'AI chưa dịch ô này.',
  untranslated:
    'AI trả lại nguyên văn, ô này chưa được dịch. Có thể dịch riêng bằng nút Cải thiện → Dịch.',
  numbers: 'Bản dịch làm đổi con số nên giữ bản gốc.',
  placeholders: 'Bản dịch làm mất chỗ trống [ ] nên giữ bản gốc.',
  names: 'Bản dịch làm đổi tên riêng hoặc thuật ngữ nên giữ bản gốc.',
  length: 'Bản dịch dài hoặc ngắn bất thường nên giữ bản gốc.',
  tooLong: 'Bản dịch dài hơn giới hạn của ô nên giữ bản gốc.',
} as const;
export type TranslationKeptReason = keyof typeof TRANSLATION_KEPT_REASONS;

export type TranslationCheck =
  | { status: 'translated'; text: string }
  | { status: 'unchanged' }
  | { status: 'kept'; reason: TranslationKeptReason; term?: string };

/** Bỏ gạch đầu dòng / ngoặc kép model tự thêm (khi bản gốc không có). */
function stripDecorations(text: string, original: string): string {
  let result = text;
  if (!/^\s*[-–•*]/.test(original)) result = result.replace(/^\s*[-–•*]\s+/, '');
  if (!/^\s*["“]/.test(original)) result = result.replace(/^\s*["“](.*)["”]\s*$/su, '$1');
  return result;
}

/**
 * Kiểm bản dịch của một ô. `terms`: tên riêng phải giữ (collectProtectedTerms). Cả ô chỉ là một tên
 * (ví dụ kỹ năng công cụ "Tin học văn phòng") thì không tự chặn chính nó: model được dịch nếu cần.
 * Model trả lại nguyên văn: là "không đổi" khi ô không rõ ngôn ngữ (tên, công cụ: "React"), nhưng là
 * "chưa dịch" khi ô rõ ràng viết bằng ngôn ngữ khác `to` (ví dụ cả đoạn mục tiêu tiếng Việt;
 * "Đọc sách" giữ nguyên khi dịch sang tiếng Anh cũng là chưa dịch).
 */
export function checkTranslation(
  original: string,
  raw: string | undefined,
  options: { terms: readonly string[]; maxLength: number; to: Language },
): TranslationCheck {
  const multiline = original.includes('\n');
  const text = raw === undefined ? '' : cleanText(stripDecorations(raw, original), { multiline });
  if (!text) return { status: 'kept', reason: 'missing' };
  if (squash(text) === squash(original)) {
    const language = sourceLanguage(original);
    return language && language !== options.to
      ? { status: 'kept', reason: 'untranslated' }
      : { status: 'unchanged' };
  }
  if (numberSignature(text) !== numberSignature(original)) {
    return { status: 'kept', reason: 'numbers' };
  }
  if (placeholderCount(text) !== placeholderCount(original)) {
    return { status: 'kept', reason: 'placeholders' };
  }
  const whole = squash(original).toLowerCase();
  for (const term of options.terms) {
    if (squash(term).toLowerCase() === whole) continue;
    if (containsTerm(original, term) && !containsTerm(text, term)) {
      return { status: 'kept', reason: 'names', term };
    }
  }
  const length = original.trim().length;
  if (length >= 20 && (text.length < length * 0.3 || text.length > length * 3)) {
    return { status: 'kept', reason: 'length' };
  }
  if (text.length > options.maxLength) return { status: 'kept', reason: 'tooLong' };
  return { status: 'translated', text };
}
