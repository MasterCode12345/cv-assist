import type { EditorTabId } from './enums.js';

/*
 * Đường dẫn trường dạng chấm theo chỉ số (PLAN §3.8): "basics.email", "basics.location.address",
 * "work.1.highlights.2". Dùng chung cho /parse (trường chưa chắc), /review (việc cần sửa)
 * và trình soạn (nhảy tới tab + ô).
 */

const SECTION_OF_ROOT: Record<string, EditorTabId> = {
  basics: 'personal',
  target: 'personal',
  work: 'experience',
  education: 'education',
  skills: 'skills',
  languages: 'skills',
  certificates: 'certificates',
  awards: 'awards',
  projects: 'projects',
  activities: 'activities',
  interests: 'interests',
};

/** Tab của trình soạn chứa trường này ("work.1.highlights.0" → "experience"). */
export function fieldPathToSection(path: string): EditorTabId {
  return SECTION_OF_ROOT[path.split('.')[0] ?? ''] ?? 'personal';
}

/** Tách đường dẫn thành các phần; phần là số nguyên thì đổi sang number. */
export function splitFieldPath(path: string): Array<string | number> {
  return path
    .split('.')
    .filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

/** Đọc giá trị theo đường dẫn; không có thì undefined. */
export function getAtPath(root: unknown, path: string): unknown {
  let current: unknown = root;
  for (const part of splitFieldPath(path)) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string | number, unknown>)[part];
  }
  return current;
}

/**
 * Trả bản sao của `root` với giá trị mới tại `path` (không sửa object gốc).
 * Phần tử trung gian không tồn tại thì giữ nguyên `root`.
 */
export function setAtPath<T>(root: T, path: string, value: unknown): T {
  const parts = splitFieldPath(path);
  const write = (node: unknown, index: number): unknown => {
    if (index === parts.length) return value;
    if (node === null || typeof node !== 'object') return node;
    const key = parts[index]!;
    const child = (node as Record<string | number, unknown>)[key];
    if (index < parts.length - 1 && (child === null || typeof child !== 'object')) return node;
    const next = write(child, index + 1);
    if (Array.isArray(node)) {
      if (typeof key !== 'number' || key >= node.length) return node;
      return node.map((item, i) => (i === key ? next : item));
    }
    return { ...(node as object), [key]: next };
  };
  return write(root, 0) as T;
}
