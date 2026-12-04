/*
 * Chuẩn hóa tên kỹ năng và từ khóa để so khớp (dùng chung cho /skills ở api và so CV với tin
 * tuyển dụng ở cả api lẫn trình duyệt). Chỉ để so sánh, không dùng để hiển thị.
 */

/** NFC, chữ thường, gộp khoảng trắng (giữ dấu tiếng Việt). */
export function normalizeKeyText(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase('vi').trim().replace(/\s+/g, ' ');
}

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng ("Kế toán" → "ke toan"). */
export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Từ chỉ cấp độ hoặc từ đệm: hai tên kỹ năng chỉ khác nhau ở các từ này được coi là CÙNG một kỹ năng
 * ("Excel" ≈ "Excel nâng cao" ≈ "Sử dụng Excel"; "Giao tiếp" ≈ "Kỹ năng giao tiếp").
 * Tên có thêm nội dung thật sự ("Excel VBA", "Tiếng Anh giao tiếp") vẫn là kỹ năng khác.
 */
export const SKILL_QUALIFIERS: readonly string[] = [
  'nâng cao',
  'cơ bản',
  'chuyên sâu',
  'chuyên nghiệp',
  'thành thạo',
  'trung cấp',
  'tốt',
  'giỏi',
  'kỹ năng',
  'khả năng',
  'sử dụng',
  'phần mềm',
  'công cụ',
  'knowledge of',
  'advanced',
  'basic',
  'intermediate',
  'proficient',
  'proficiency',
  'expert',
  'expertise',
  'in depth',
  'strong',
  'skills',
  'skill',
  'using',
  'software',
].sort((a, b) => b.length - a.length);

/** Phần lõi của tên kỹ năng (bỏ hoa thường, dấu câu và từ chỉ cấp độ) để so gần trùng. */
export function skillCore(name: string): string {
  let core = ` ${normalizeKeyText(name).replace(/[()[\],.;:/–-]+/g, ' ')} `;
  for (const word of SKILL_QUALIFIERS) core = core.split(` ${word} `).join(' ');
  const result = core.replace(/\s+/g, ' ').trim();
  return result || normalizeKeyText(name);
}

/** Tiền tố hãng hay gặp trước tên sản phẩm ("MS Excel", "Microsoft Excel", "Google Sheets"). */
const VENDOR_PREFIX = /^(?:ms|microsoft|google|adobe|apple|amazon|aws)\s+(?=\S)/;

/**
 * Khóa so khớp của một từ khóa kỹ năng: lõi kỹ năng, bỏ dấu, bỏ tiền tố hãng, gộp biến thể
 * ".js" ("ReactJS" = "React.js" = "React"), "&" = "and"/"và". Giữ "#", "+" ("C#", "C++" khác "C"),
 * cùng cách tách từ với matchTokens để tìm được trong câu chữ.
 * Ví dụ: "MS Excel nâng cao" → "excel"; "Node.js" → "node"; "Kế toán thuế" → "ke toan thue".
 */
export function skillMatchKey(name: string): string {
  const core = foldText(skillCore(name.replace(/\.js\b/gi, 'js')))
    .replace(/&/g, ' and ')
    .replace(/\s+va\s+/g, ' and ')
    .replace(/[^\p{L}\p{N}#+\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return core
    .replace(VENDOR_PREFIX, '')
    .split(' ')
    .map((word) => (word.length > 3 && word.endsWith('js') ? word.slice(0, -2) : word))
    .join(' ');
}

/** Tách chuỗi đã bỏ dấu thành các từ (chữ, số, "#", "+" của "C#", "C++"). */
export function matchTokens(text: string): string[] {
  return foldText(text.replace(/\.js\b/gi, 'js'))
    .split(/[^\p{L}\p{N}#+]+/u)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith('js') ? word.slice(0, -2) : word));
}

/** `needle` (các từ) có xuất hiện nguyên cụm, liền nhau, trong `haystack` (các từ) không. */
export function containsTokens(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}
