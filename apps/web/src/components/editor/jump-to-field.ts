/*
 * Nhảy tới đúng ô của trình soạn theo đường dẫn trường của CV ("basics.summary",
 * "work.1.highlights.2", "skills"…). Dùng cho "Kiểm tra CV" (việc cần sửa, góp ý của AI) và hộp
 * thoại "CV còn chỗ cần điền" khi Xuất PDF.
 *
 * Quy ước đánh dấu trong DOM (team vnejob giữ nguyên nếu dùng lại):
 * - `data-list-section="work"`: khối của một mục dạng danh sách;
 * - `data-list-item="1"`: phần tử thứ 1 (đếm từ 0) trong khối đó;
 * - `data-field="highlights"`: ô nhập, tính từ phần tử chứa nó (thông tin cá nhân tính từ
 *   `basics`: "summary", "location.address"); `data-field="new"` là ô "thêm mới" của mục.
 */

export interface LocatedField {
  /** Phần tử chứa ô (phần tử danh sách, khối mục hoặc cả tab). */
  scope: HTMLElement;
  /** Khung của ô (có `data-field`), null nếu không tìm thấy. */
  field: HTMLElement | null;
  /** Dòng thứ mấy của ô gạch đầu dòng ("work.0.highlights.2" → 2). */
  line: number | null;
}

const attr = (name: string, value: string) => `[${name}="${CSS.escape(value)}"]`;

export function locateField(panel: HTMLElement, path: string): LocatedField {
  const parts = path.split('.').filter(Boolean);
  const root = parts[0] ?? '';
  if (root === 'basics' || root === 'target') {
    const key = parts.slice(1).join('.');
    const field = key ? panel.querySelector<HTMLElement>(attr('data-field', key)) : null;
    return { scope: field ?? panel, field, line: null };
  }
  const section =
    panel.querySelector<HTMLElement>(attr('data-list-section', root)) ??
    panel.querySelector<HTMLElement>(attr('data-field', root)) ??
    panel;
  const index = parts[1];
  if (index === undefined || !/^\d+$/.test(index)) {
    // Cả mục ("skills"): tới ô "thêm mới" nếu có
    return {
      scope: section,
      field: section.querySelector<HTMLElement>(attr('data-field', 'new')),
      line: null,
    };
  }
  const item = section.querySelector<HTMLElement>(attr('data-list-item', index)) ?? section;
  const key = parts[2];
  const lineText = parts[3];
  return {
    scope: item,
    field: key ? item.querySelector<HTMLElement>(attr('data-field', key)) : null,
    line: lineText !== undefined && /^\d+$/.test(lineText) ? Number(lineText) : null,
  };
}

const flashTimers = new WeakMap<HTMLElement, number>();

/** Viền sáng quanh phần tử trong 2 giây (CSS [data-flash] trong globals.css). */
export function flash(element: HTMLElement): void {
  window.clearTimeout(flashTimers.get(element));
  element.removeAttribute('data-flash');
  void element.offsetWidth; // chạy lại hiệu ứng nếu bấm liên tiếp
  element.setAttribute('data-flash', '');
  flashTimers.set(
    element,
    window.setTimeout(() => element.removeAttribute('data-flash'), 2000),
  );
}

type TextControl = HTMLInputElement | HTMLTextAreaElement;

const isTextControl = (element: Element | null): element is TextControl =>
  element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement;

function select(control: TextControl, start: number, end: number) {
  try {
    control.setSelectionRange(start, end);
  } catch {
    // input type="email"/"date" không hỗ trợ chọn chữ
  }
}

/**
 * Cuộn tới ô, đặt con trỏ vào đó và làm sáng khung ô. `select`: đoạn chữ cần chọn sẵn
 * (placeholder) để người dùng gõ đè; ô gạch đầu dòng thì chọn đúng dòng.
 * Trả về false nếu không tìm thấy ô (đã cuộn tới phần tử chứa nó).
 */
export function focusLocatedField(
  target: LocatedField,
  options: { select?: string } = {},
): boolean {
  let control: HTMLElement | null =
    target.field?.querySelector<HTMLElement>(
      'textarea, input:not([type="file"]):not([type="hidden"]), button[role="combobox"]',
    ) ?? null;
  const wanted = options.select;
  if (wanted && !(isTextControl(control) && control.value.includes(wanted))) {
    // Placeholder nằm ở ô chưa đánh dấu: tìm theo nội dung trong phần tử chứa nó
    control =
      [...target.scope.querySelectorAll<TextControl>('input, textarea')].find((el) =>
        el.value.includes(wanted),
      ) ?? control;
  }
  const frame = control?.closest<HTMLElement>('[data-field]') ?? target.field ?? target.scope;
  flash(frame);
  if (!control) {
    target.scope.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return false;
  }
  control.scrollIntoView({ block: 'center' });
  control.focus({ preventScroll: true });
  if (!isTextControl(control)) return true;

  const value = control.value;
  let start = -1;
  let end = -1;
  if (target.line !== null && control instanceof HTMLTextAreaElement) {
    const lines = value.split('\n');
    const text = lines[target.line];
    if (text !== undefined) {
      start = lines.slice(0, target.line).reduce((sum, l) => sum + l.length + 1, 0);
      end = start + text.length;
    }
  }
  if (wanted) {
    const at = value.indexOf(wanted, Math.max(start, 0));
    const found = at >= 0 ? at : value.indexOf(wanted);
    if (found >= 0) {
      start = found;
      end = found + wanted.length;
    }
  }
  if (start >= 0) select(control, start, end);
  else select(control, value.length, value.length);
  return true;
}
