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

/**
 * Loại / quy mô nơi làm việc model hay tự thêm ("làm việc tại các agency", "môi trường tập đoàn").
 * Cùng cách kiểm như bằng cấp: chỉ được có khi input đã nhắc tới. Ngành của nơi làm việc
 * ("công ty bán lẻ") khó phân biệt với ngành của ứng viên nên chỉ dựa vào prompt.
 */
const WORKPLACE_TYPES: readonly Concept[] = [
  { id: 'agency', terms: ['agency', 'agencies', 'công ty quảng cáo', 'công ty truyền thông'] },
  { id: 'corporation', terms: ['tập đoàn', 'corporation', 'corporations', 'conglomerate'] },
  { id: 'startup', terms: ['startup', 'startups', 'start-up', 'start-ups', 'khởi nghiệp'] },
  { id: 'fdi', terms: ['fdi', 'vốn nước ngoài', 'công ty nước ngoài', 'doanh nghiệp nước ngoài'] },
  { id: 'multinational', terms: ['đa quốc gia', 'multinational', 'multinationals', 'mnc', 'mncs'] },
  { id: 'state-owned', terms: ['nhà nước', 'state-owned'] },
  { id: 'sme', terms: ['sme', 'smes', 'vừa và nhỏ', 'nhỏ và vừa'] },
];

const WORKPLACE_PATTERNS = new Map(
  WORKPLACE_TYPES.map((concept) => [
    concept.id,
    new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${concept.terms.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,
      'iu',
    ),
  ]),
);

function workplaceTypesIn(text: string): Set<string> {
  const clean = stripPlaceholders(text);
  return new Set(
    WORKPLACE_TYPES.filter((c) => WORKPLACE_PATTERNS.get(c.id)!.test(clean)).map((c) => c.id),
  );
}

/** Các loại nơi làm việc có trong `output` mà input không nhắc tới. Mảng rỗng = dùng được. */
export function findUnsupportedWorkplaceTypes(output: string, inputs: readonly string[]): string[] {
  const found = workplaceTypesIn(output);
  if (found.size === 0) return [];
  const given = workplaceTypesIn(inputs.join('\n'));
  return [...found].filter((id) => !given.has(id));
}
