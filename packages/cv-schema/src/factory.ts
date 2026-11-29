import type { z } from 'zod';
import {
  CvSchema,
  LIST_SECTION_SCHEMAS,
  type Cv,
  type CvInput,
  type ListSectionKey,
} from './cv.js';

/** Tạo id cho phần tử mảng. Chạy được ở Node 22 và trình duyệt (secure context, kể cả localhost). */
export function newId(): string {
  return globalThis.crypto.randomUUID();
}

/** CV rỗng hợp lệ, có thể truyền sẵn ngôn ngữ, mẫu, định hướng… */
export function createEmptyCv(input: CvInput = {}): Cv {
  return CvSchema.parse(input);
}

export type ListItem<K extends ListSectionKey> = z.output<(typeof LIST_SECTION_SCHEMAS)[K]>;
export type ListItemInput<K extends ListSectionKey> = z.input<(typeof LIST_SECTION_SCHEMAS)[K]>;

/**
 * Tạo một phần tử mới cho mục dạng danh sách, đã có id và giá trị mặc định.
 * Với `skills` và `interests` phải truyền `name` (không được rỗng).
 */
export function createListItem<K extends ListSectionKey>(
  section: K,
  input: Partial<ListItemInput<K>> = {},
): ListItem<K> {
  return LIST_SECTION_SCHEMAS[section].parse({ id: newId(), ...input }) as ListItem<K>;
}
