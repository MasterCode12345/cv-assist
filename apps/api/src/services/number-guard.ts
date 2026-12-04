/**
 * Lớp chặn số liệu bịa (bằng code, không chỉ dựa vào prompt).
 * So mọi con số trong kết quả của model với các con số có trong input; số nào MỚI xuất hiện
 * được thay bằng placeholder: "[X%]" nếu là phần trăm, "[X]" với số khác.
 *
 * - Một con số được coi là đã có nếu khớp với input theo một trong các cách đọc:
 *   bỏ dấu phân cách ("1.500" = "1,500" = "1500") hoặc đọc dấu phẩy/chấm là phần thập phân
 *   ("4,2" = "4.2").
 * - Bỏ qua số dính liền với chữ (tên riêng như "HTML5", "B2B", "Q4", "ISO9001", "Web3").
 * - Bỏ qua phần nằm trong ngoặc vuông (placeholder có sẵn), trừ ngoặc chỉ chứa một con số:
 *   số có trong input thì bỏ ngoặc ("[2] năm" → "2 năm"; model đôi khi bắt chước kiểu placeholder
 *   với chính dữ liệu người dùng đã cho), số mới thì thành "[X]" / "[X%]" như mọi số bịa khác.
 */

const NUMBER = /(?<![\p{L}\d])\d+(?:[.,]\d+)*(?![\p{L}\d])(\s?%)?/gu;
const BRACKETS = /\[[^\]]*\]/g;
const BRACKETED_NUMBER = /^\[\s*(\d+(?:[.,]\d+)*)(\s?%)?\s*\]$/u;

/** Các cách đọc của một con số (để so khớp không phụ thuộc kiểu viết). */
export function numberKeys(token: string): string[] {
  const keys = new Set<string>();
  const digitsOnly = token.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');
  keys.add(digitsOnly);
  if (/^\d+[.,]\d+$/.test(token)) {
    const asDecimal = Number(token.replace(',', '.'));
    if (Number.isFinite(asDecimal)) keys.add(String(asDecimal));
  }
  return [...keys];
}

/** Mọi con số (theo mọi cách đọc) xuất hiện trong các đoạn input. */
export function collectNumberKeys(texts: readonly string[]): Set<string> {
  const keys = new Set<string>();
  for (const text of texts) {
    for (const match of text.replace(BRACKETS, ' ').matchAll(NUMBER)) {
      const token = match[0].replace(/\s?%$/, '');
      for (const key of numberKeys(token)) keys.add(key);
    }
  }
  return keys;
}

function guardSegment(
  segment: string,
  allowed: ReadonlySet<string>,
): { text: string; replaced: number } {
  let replaced = 0;
  const text = segment.replace(NUMBER, (match, percent: string | undefined) => {
    const token = percent ? match.slice(0, -percent.length) : match;
    if (numberKeys(token).some((key) => allowed.has(key))) return match;
    replaced++;
    return percent ? '[X%]' : '[X]';
  });
  return { text, replaced };
}

/** Ngoặc vuông chỉ chứa một con số: bỏ ngoặc nếu số có trong input, nếu không thì thành placeholder. */
function guardBracket(
  bracket: string,
  allowed: ReadonlySet<string>,
): { text: string; replaced: number } {
  const number = BRACKETED_NUMBER.exec(bracket);
  if (!number?.[1]) return { text: bracket, replaced: 0 };
  const percent = number[2];
  if (numberKeys(number[1]).some((key) => allowed.has(key))) {
    return { text: number[1] + (percent ?? ''), replaced: 0 };
  }
  return { text: percent ? '[X%]' : '[X]', replaced: 1 };
}

/** Thay các con số không có trong input bằng placeholder. Phần trong [ ] giữ nguyên (xem guardBracket). */
export function guardNumbers(
  text: string,
  allowed: ReadonlySet<string>,
): { text: string; replaced: number } {
  let replaced = 0;
  let result = '';
  let last = 0;
  for (const match of text.matchAll(BRACKETS)) {
    const guarded = guardSegment(text.slice(last, match.index), allowed);
    const bracket = guardBracket(match[0], allowed);
    result += guarded.text + bracket.text;
    replaced += guarded.replaced + bracket.replaced;
    last = match.index + match[0].length;
  }
  const tail = guardSegment(text.slice(last), allowed);
  return { text: result + tail.text, replaced: replaced + tail.replaced };
}

export const hasPlaceholder = (text: string): boolean => /\[[^\]]+\]/.test(text);

/* ---- Giữ từ ước lượng ("khoảng 50 triệu" không được thành "50 triệu") --------------------
 * Chỉ dùng các từ rõ nghĩa "xấp xỉ" để ít báo nhầm: không dùng "hơn", "trên", "dưới", "over"
 * ("nhanh hơn 30%" là so sánh chính xác; "trên 3 nền tảng" là "on 3 platforms").
 */
const APPROX_VI = [
  'khoảng chừng',
  'ước khoảng',
  'ước chừng',
  'ước tính',
  'xấp xỉ',
  'khoảng',
  'chừng',
  'tầm',
  'gần',
];
const APPROX_EN = [
  'approximately',
  'approx.',
  'approx',
  'around',
  'about',
  'nearly',
  'almost',
  'roughly',
  'up to',
];
const APPROX_SYMBOLS = ['~', '≈'];
const APPROX_WORDS = [...APPROX_VI, ...APPROX_EN].sort((a, b) => b.length - a.length);
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const APPROX_BEFORE = new RegExp(
  `(?:(?<![\\p{L}\\p{N}])(${APPROX_WORDS.map(escape).join('|')})|(${APPROX_SYMBOLS.map(escape).join('|')}))\\s*$`,
  'iu',
);

/** Từ ước lượng đứng ngay trước vị trí `index` (nếu có), viết thường. */
function approxMarkerBefore(text: string, index: number): string | null {
  const match = APPROX_BEFORE.exec(text.slice(Math.max(0, index - 20), index));
  return match ? (match[1] ?? match[2] ?? '').toLocaleLowerCase('vi') : null;
}

/**
 * Những con số mà MỌI lần xuất hiện trong input đều đi kèm từ ước lượng, cùng từ đã dùng.
 * (Số vừa có dạng ước lượng vừa có dạng chính xác thì bỏ qua, để không đoán sai.)
 */
export function collectApproximateNumbers(texts: readonly string[]): Map<string, string> {
  const approx = new Map<string, string>();
  const exact = new Set<string>();
  for (const text of texts) {
    const clean = text.normalize('NFC').replace(BRACKETS, (m) => ' '.repeat(m.length));
    for (const match of clean.matchAll(NUMBER)) {
      const keys = numberKeys(match[0].replace(/\s?%$/, ''));
      const marker = approxMarkerBefore(clean, match.index);
      for (const key of keys) {
        if (marker) {
          if (!approx.has(key)) approx.set(key, marker);
        } else exact.add(key);
      }
    }
  }
  for (const key of exact) approx.delete(key);
  return approx;
}

/**
 * Thêm lại từ ước lượng trước con số mà input ghi là ước lượng nhưng kết quả viết như số chính xác.
 * Từ của input được dùng lại nếu cùng ngôn ngữ đầu ra; khác ngôn ngữ thì dùng "~".
 */
export function keepApproximations(
  text: string,
  approx: Map<string, string>,
  language: 'vi' | 'en',
): { text: string; restored: number } {
  if (approx.size === 0) return { text, restored: 0 };
  let restored = 0;
  let result = '';
  let last = 0;
  const masked = text.replace(BRACKETS, (m) => ' '.repeat(m.length));
  for (const match of masked.matchAll(NUMBER)) {
    const keys = numberKeys(match[0].replace(/\s?%$/, ''));
    const marker = keys.map((key) => approx.get(key)).find(Boolean);
    if (!marker || approxMarkerBefore(text, match.index)) continue;
    const sameLanguage =
      APPROX_SYMBOLS.includes(marker) ||
      (language === 'vi' ? APPROX_VI : APPROX_EN).includes(marker);
    const insert = sameLanguage ? (APPROX_SYMBOLS.includes(marker) ? marker : `${marker} `) : '~';
    result += text.slice(last, match.index) + insert;
    last = match.index;
    restored++;
  }
  return { text: result + text.slice(last), restored };
}
