import type { Cv } from './cv.js';

/*
 * Placeholder là chỗ AI để lại cho người dùng tự điền, viết trong ngoặc vuông:
 * "[tên công ty]", "[X%]", "[số năm]". Dùng chung cho trình soạn (tô vàng, nhắc trước khi xuất PDF)
 * và cho bước kiểm tra CV ở Phase 4 (/review phải báo "không còn placeholder").
 */

/** Một placeholder: ngoặc vuông chứa 1–80 ký tự, không xuống dòng, không lồng ngoặc. */
export const PLACEHOLDER_PATTERN = /\[[^[\]\n]{1,80}\]/g;

/** Chuỗi có placeholder hay không. */
export const hasPlaceholder = (text: string): boolean => new RegExp(PLACEHOLDER_PATTERN).test(text);

/** Tách chuỗi thành các đoạn thường và đoạn placeholder (giữ nguyên thứ tự, nối lại ra chuỗi gốc). */
export function splitPlaceholders(text: string): Array<{ text: string; placeholder: boolean }> {
  const parts: Array<{ text: string; placeholder: boolean }> = [];
  let last = 0;
  for (const match of text.matchAll(new RegExp(PLACEHOLDER_PATTERN))) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), placeholder: false });
    parts.push({ text: match[0], placeholder: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), placeholder: false });
  return parts;
}

export interface PlaceholderHit {
  /** Đường dẫn trường, ví dụ "basics.summary", "work.0.highlights.2". */
  field: string;
  /** Placeholder, kể cả ngoặc: "[tên công ty]". */
  placeholder: string;
  /** Đoạn chữ quanh placeholder (tối đa ~70 ký tự) để người dùng nhận ra chỗ đó. */
  context: string;
}

/** Các trường không do người dùng gõ chữ: bỏ qua khi tìm. */
const SKIP_KEYS = new Set(['id', 'image', 'template', 'language', 'schemaVersion', 'target']);

function snippet(text: string, start: number, end: number): string {
  let from = Math.max(0, start - 30);
  let to = Math.min(text.length, end + 30);
  // Không cắt giữa từ: lùi/tiến tới khoảng trắng gần nhất (nếu có trong đoạn đã chọn)
  if (from > 0) {
    const space = text.indexOf(' ', from);
    if (space >= 0 && space < start) from = space + 1;
  }
  if (to < text.length) {
    const space = text.lastIndexOf(' ', to);
    if (space >= end) to = space;
  }
  const body = text.slice(from, to).replace(/\s+/g, ' ').trim();
  return `${from > 0 ? '…' : ''}${body}${to < text.length ? '…' : ''}`;
}

/** Mọi placeholder còn trong CV, theo thứ tự trường trong CV. */
export function findPlaceholders(cv: Cv): PlaceholderHit[] {
  const hits: PlaceholderHit[] = [];
  const visit = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(new RegExp(PLACEHOLDER_PATTERN))) {
        hits.push({
          field: path,
          placeholder: match[0],
          context: snippet(value, match.index, match.index + match[0].length),
        });
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}.${index}`));
    } else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (!SKIP_KEYS.has(key)) visit(child, path ? `${path}.${key}` : key);
      }
    }
  };
  visit(cv, '');
  return hits;
}
