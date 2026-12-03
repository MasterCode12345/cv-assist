/**
 * Thời gian chờ theo LOẠI TÁC VỤ (ms).
 * - timeoutMs: tổng thời gian cho model chính của tác vụ, tính cả các lần thử lại.
 * - fallbackTimeoutMs: thời gian cho MỘT lần gọi model fast khi model main quá tải/hết giờ
 *   (chỉ có ở tác vụ dùng model main). Không có trường này thì không tự chuyển model.
 *
 * Số đo thực tế ngày 2026-12-03 (key Gemini miễn phí, dữ liệu giả, xem PLAN.md "Đo model"):
 * - gemini-3.5-flash-lite trả lời trong 0,7–1,5 giây (skills, fix, shorten, professional).
 * - Các model Flash lớn hơn trả 503 sau 1–40 giây, hoặc không trả lời trong 90 giây.
 * Vì vậy: tác vụ model fast cho 15 giây (gấp ~10 lần thời gian thật, đủ cho 2 lần thử lại);
 * tác vụ model main cho 20 giây rồi chuyển sang fast thêm 15 giây (tối đa ~35 giây).
 */
export interface TaskTimeout {
  timeoutMs: number;
  fallbackTimeoutMs?: number;
}

const FAST_TASK: TaskTimeout = { timeoutMs: 15_000 };
const MAIN_TASK: TaskTimeout = { timeoutMs: 20_000, fallbackTimeoutMs: 15_000 };

export const TASK_TIMEOUTS = {
  /** /skills: model fast. */
  skills: FAST_TASK,
  /** /improve-text fix, shorten: model fast. */
  'improve-text:fix': FAST_TASK,
  'improve-text:shorten': FAST_TASK,
  /** /improve-text professional, translate: model main, tự chuyển sang fast nếu cần. */
  'improve-text:professional': MAIN_TASK,
  'improve-text:translate': MAIN_TASK,
} as const satisfies Record<string, TaskTimeout>;

export type TaskName = keyof typeof TASK_TIMEOUTS;
