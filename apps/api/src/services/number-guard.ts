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

function guardSegment(segment: string, allowed: Set<string>): { text: string; replaced: number } {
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
function guardBracket(bracket: string, allowed: Set<string>): { text: string; replaced: number } {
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
  allowed: Set<string>,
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
