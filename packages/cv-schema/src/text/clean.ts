import type { Language } from '../enums.js';

/*
 * Làm sạch chữ bóc tách từ CV (PDF/DOCX/ảnh) trước khi đưa vào trình soạn.
 * Dùng chung cho /parse và cho bên tích hợp (vnejob) nếu tự bóc tách.
 */

/**
 * Ký tự rác thường gặp khi bóc chữ từ CV (sửa lỗi b):
 * - vùng Private Use (icon font Font Awesome, Wingdings… của mẫu TopCV/Canva/Word): U+E000–U+F8FF,
 *   U+F0000–U+FFFFD, U+100000–U+10FFFD;
 * - U+FFFD (ký tự không giải mã được), U+FFFC (chỗ đặt object);
 * - "▯" / "□" mà model hay in ra thay cho icon nó không đọc được.
 */
const JUNK = /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}\uFFFD\uFFFC\u25AF\u25A1]/gu;

/** Ký tự điều khiển (trừ \n, \t) và ký tự độ rộng 0, gạch nối mềm. */
const INVISIBLE =
  // eslint-disable-next-line no-control-regex -- cố ý bỏ ký tự điều khiển lẫn trong chữ bóc tách
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200D\u2060\uFEFF]/g;

/** Các loại khoảng trắng đặc biệt → dấu cách thường. */
const SPACES = /[\t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

export interface CleanTextOptions {
  /** Giữ xuống dòng (ô nhiều dòng). Mặc định false: gộp thành một dòng. */
  multiline?: boolean;
}

/** Số ký tự rác (icon, U+FFFD…) trong chuỗi, để thống kê. */
export function countJunkCharacters(value: string): number {
  return value.match(JUNK)?.length ?? 0;
}

/**
 * Xóa ký tự rác, ký tự vô hình; chuẩn hóa NFC; gộp khoảng trắng.
 * Ô một dòng: mọi xuống dòng thành dấu cách. Ô nhiều dòng: giữ xuống dòng, tối đa một dòng trống liên tiếp.
 */
export function cleanText(value: string, options: CleanTextOptions = {}): string {
  const lines = value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(JUNK, ' ')
    .replace(INVISIBLE, '')
    .replace(SPACES, ' ')
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' ').trim());
  if (!options.multiline) return lines.filter(Boolean).join(' ');
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Ký hiệu đầu gạch đầu dòng (kể cả số thứ tự "1." "2)" và chữ "a)"). */
const BULLET = /^(?:[•●▪◦‣⁃∙·\-*–—+✓✔➢➤►▶>❖♦◆■○◇→]+|\d{1,2}[.)]|[a-z][)])\s*/u;

/** Dòng có mở đầu bằng ký hiệu gạch đầu dòng hay không. */
export const startsWithBullet = (line: string): boolean => BULLET.test(line.trimStart());

/** Bỏ ký hiệu gạch đầu dòng ở đầu dòng. */
export const stripBulletMarker = (line: string): string => line.trim().replace(BULLET, '').trim();

/** Kết thúc câu: . ! ? : ; … (có thể kèm ngoặc/nháy đóng). */
const SENTENCE_END = /[.!?:;…]["'”’)\]]*$/u;

/**
 * Phần sau gạch nối thường là một từ ghép có gạch nối thật ("back-end", "end-to-end",
 * "data-driven"): khi dòng bị ngắt ngay tại gạch nối này thì giữ gạch nối.
 */
const COMPOUND_TAILS = new Set([
  'end',
  'based',
  'level',
  'time',
  'term',
  'side',
  'up',
  'on',
  'in',
  'out',
  'of',
  'to',
  'the',
  'made',
  'driven',
  'oriented',
  'facing',
  'specific',
  'related',
  'friendly',
  'owned',
  'quality',
  'scale',
  'stack',
  'commerce',
  'mail',
  'learning',
  'heavy',
  'year',
  'month',
  'page',
  'house',
]);

/**
 * Nối hai dòng bị ngắt bằng gạch nối (CV tiếng Anh): "re-" + "sponsive" → "responsive",
 * "back-" + "end" → "back-end". Trả null nếu không phải trường hợp này.
 */
function joinHyphenated(line: string, next: string): string | null {
  const match = /(\p{L}+)-$/u.exec(line);
  const nextWord = /^(\p{Ll}[\p{L}]*)/u.exec(next);
  if (!match || !nextWord) return null;
  const head = match[1]!;
  const tail = nextWord[1]!.toLowerCase();
  // "e-commerce", "x-ray": phần đầu một chữ cái là từ ghép thật
  const keepHyphen = head.length === 1 || COMPOUND_TAILS.has(tail);
  return keepHyphen ? `${line}${next}` : `${line.slice(0, -1)}${next}`;
}

/** Dòng `line` còn tiếp sang `next` (cùng một câu) hay không. */
function continues(line: string, next: string): boolean {
  if (!line || !next || startsWithBullet(next)) return false;
  if (SENTENCE_END.test(line)) return false;
  // Dấu phẩy hoặc từ nối cuối dòng: câu chắc chắn còn tiếp
  if (/[,–—&]$|\s(?:và|hoặc|của|với|cho|các|những|and|or|of|with|for|to|the|a|an)$/iu.test(line))
    return true;
  return /^[\p{Ll}\p{N}(]/u.test(next);
}

/**
 * Nối các dòng bị ngắt giữa câu (sửa lỗi c), giữ đoạn văn (dòng trống) và các dòng gạch đầu dòng.
 * Một dòng được nối với dòng sau khi không kết thúc câu và dòng sau không phải gạch đầu dòng mới,
 * đồng thời dòng sau mở đầu bằng chữ thường/chữ số hoặc dòng trước kết thúc bằng dấu phẩy/từ nối.
 * CV tiếng Anh: từ bị ngắt bằng gạch nối được nối lại.
 */
export function unwrapLines(text: string, language: Language): string {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => {
      const lines = paragraph
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const out: string[] = [];
      for (const line of lines) {
        const previous = out.at(-1);
        if (previous !== undefined) {
          if (language === 'en') {
            const joined = joinHyphenated(previous, line);
            if (joined !== null) {
              out[out.length - 1] = joined;
              continue;
            }
          }
          if (continues(previous, line)) {
            out[out.length - 1] = `${previous} ${line}`;
            continue;
          }
        }
        out.push(line);
      }
      return out.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Ký hiệu gạch đầu dòng đứng giữa dòng ("Việc A • Việc B"); không dùng "-" vì dễ trùng gạch nối. */
const INLINE_BULLET = /\s+[•●▪➢➤►✓✔❖]\s+/u;

/**
 * Tách một khối chữ thành các gạch đầu dòng: theo ký hiệu đầu dòng và ký hiệu giữa dòng,
 * nối dòng bị ngắt trong từng gạch, bỏ ký hiệu, bỏ gạch rỗng.
 */
export function splitBullets(text: string, language: Language): string[] {
  const lines = cleanText(text, { multiline: true })
    .split('\n')
    // Phần tách ra từ ký hiệu giữa dòng là một gạch mới: gắn lại ký hiệu để không bị nối vào gạch trước
    .flatMap((line) => line.split(INLINE_BULLET).map((part, i) => (i === 0 ? part : `• ${part}`)))
    .map((l) => l.trim())
    .filter(Boolean);
  const groups: string[] = [];
  for (const line of lines) {
    if (groups.length === 0 || startsWithBullet(line)) groups.push(line);
    else groups[groups.length - 1] += `\n${line}`;
  }
  return groups
    .map((group) => unwrapLines(stripBulletMarker(group), language).replace(/\n+/g, ' ').trim())
    .filter(Boolean);
}

/** "LÊ THỊ MAI" → "Lê Thị Mai". Tên đã có chữ thường thì giữ nguyên. */
export function toNameCase(name: string, language: Language): string {
  const locale = language === 'vi' ? 'vi' : 'en';
  if (!/\p{Lu}/u.test(name) || /\p{Ll}/u.test(name)) return name;
  return name
    .toLocaleLowerCase(locale)
    .replace(
      /(^|[\s\-'’])(\p{Ll})/gu,
      (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase(locale),
    );
}
