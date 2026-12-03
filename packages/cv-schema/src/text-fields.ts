import type { Cv } from './cv.js';

/** Các trường không do người dùng gõ chữ: bỏ qua khi duyệt. */
const SKIP_KEYS = new Set(['id', 'image', 'template', 'language', 'schemaVersion', 'target']);

/**
 * Gọi `visit(path, value)` cho mọi trường chữ người dùng gõ trong CV, theo thứ tự trường trong CV
 * ("basics.summary", "work.0.highlights.2"…). Bỏ qua id, ảnh, mẫu CV, ngôn ngữ và định hướng.
 */
export function forEachTextField(cv: Cv, visit: (path: string, value: string) => void): void {
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') visit(path, value);
    else if (Array.isArray(value)) value.forEach((item, index) => walk(item, `${path}.${index}`));
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (!SKIP_KEYS.has(key)) walk(child, path ? `${path}.${key}` : key);
      }
    }
  };
  walk(cv, '');
}
