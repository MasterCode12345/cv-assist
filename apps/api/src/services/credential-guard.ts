/**
 * Chặn bằng cấp / trường học do model tự thêm (bằng code, bổ sung cho quy tắc trong prompt).
 *
 * Mỗi "khái niệm" (cử nhân, thạc sĩ, đại học…) chỉ được có trong kết quả khi input đã nhắc tới
 * khái niệm đó, dưới bất kỳ cách viết vi/en nào. Chỉ kiểm các từ rõ nghĩa để ít báo nhầm:
 * - không kiểm chức danh hay tên công ty (dễ trùng câu bình thường như "phát triển lên vị trí
 *   trưởng nhóm"); phần đó chỉ dựa vào prompt;
 * - bỏ qua phần trong ngoặc vuông (placeholder như "[tên trường]");
 * - "tốt nghiệp", "degree" được coi là có khi input có bất kỳ bằng cấp hay trường nào, hoặc khi
 *   cấp độ kinh nghiệm là "sinh viên mới tốt nghiệp".
 * Không dùng "BSc/MSc" (trùng "BSC" – Balanced Scorecard) và "engineer" (chức danh phổ biến).
 */

interface Concept {
  id: string;
  terms: readonly string[];
  /** Khái niệm này được coi là có nếu input có một trong các khái niệm sau. */
  impliedBy?: readonly string[];
}

const DEGREES_AND_SCHOOLS = ['bachelor', 'engineer', 'master', 'doctor', 'college', 'university'];

const CONCEPTS: readonly Concept[] = [
  { id: 'bachelor', terms: ['cử nhân', 'bachelor', "bachelor's"] },
  { id: 'engineer', terms: ['kỹ sư', 'kĩ sư'] },
  { id: 'master', terms: ['thạc sĩ', 'thạc sỹ', "master's", 'master of', 'mba'] },
  { id: 'doctor', terms: ['tiến sĩ', 'tiến sỹ', 'phd', 'ph.d', 'doctorate'] },
  { id: 'college', terms: ['cao đẳng', 'college'] },
  { id: 'university', terms: ['đại học', 'học viện', 'university'] },
  {
    id: 'graduate',
    terms: ['tốt nghiệp', 'bằng cấp', 'văn bằng', 'graduate', 'graduated', 'graduation', 'degree'],
    impliedBy: DEGREES_AND_SCHOOLS,
  },
];

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PATTERNS = new Map(
  CONCEPTS.map((concept) => [
    concept.id,
    new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${concept.terms.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,
      'iu',
    ),
  ]),
);

const stripPlaceholders = (text: string) => text.normalize('NFC').replace(/\[[^\]]*\]/g, ' ');

function conceptsIn(text: string): Set<string> {
  const clean = stripPlaceholders(text);
  return new Set(CONCEPTS.filter((c) => PATTERNS.get(c.id)!.test(clean)).map((c) => c.id));
}

/**
 * Các khái niệm bằng cấp / trường học có trong `output` mà input không hề nhắc tới.
 * Mảng rỗng nghĩa là kết quả dùng được.
 */
export function findUnsupportedCredentials(output: string, inputs: readonly string[]): string[] {
  const found = conceptsIn(output);
  if (found.size === 0) return [];
  const given = conceptsIn(inputs.join('\n'));
  return CONCEPTS.filter(
    (c) => found.has(c.id) && !given.has(c.id) && !(c.impliedBy ?? []).some((id) => given.has(id)),
  ).map((c) => c.id);
}
