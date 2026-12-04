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
  /** /rewrite-bullets: model main (đầu ra ngắn, như professional). */
  'rewrite-bullets': MAIN_TASK,
  /** /draft: model main, đầu ra dài hơn (3 mục tiêu + kỹ năng + chứng chỉ) nên cho thêm 5 giây. */
  draft: { timeoutMs: 25_000, fallbackTimeoutMs: 20_000 },
  /**
   * /parse: model main đọc cả file (PDF/ảnh) và trả JSON dài (cả CV) nên cho 60 giây,
   * model dự phòng thêm 45 giây. Giao diện báo "có thể mất tới 1 phút".
   */
  parse: { timeoutMs: 60_000, fallbackTimeoutMs: 45_000 },
  /**
   * /review: model main đọc cả CV (đã bỏ thông tin cá nhân) và trả 3–5 góp ý. Smoke thật
   * 2026-12-03 (flash-lite): 10,0 và 22,5 giây, nên cho 35 giây, model dự phòng thêm 25 giây.
   * Giao diện có nút Dừng.
   */
  review: { timeoutMs: 35_000, fallbackTimeoutMs: 25_000 },
  /**
   * /match bước 1: trích yêu cầu từ tin tuyển dụng (≤ 8000 ký tự, đầu ra là danh sách ngắn).
   * Kết quả cache theo tin nên chỉ lần đầu mới gọi. Ước lượng như /review.
   */
  'match:requirements': { timeoutMs: 35_000, fallbackTimeoutMs: 25_000 },
  /** /match bước 3: viết lại mục tiêu nghề nghiệp (đầu ra ngắn, như /rewrite-bullets). */
  'match:summary': { timeoutMs: 25_000, fallbackTimeoutMs: 20_000 },
  /** /translate-cv: dịch cả CV (đầu ra dài gần bằng đầu vào), cho như /parse. */
  'translate-cv': { timeoutMs: 60_000, fallbackTimeoutMs: 45_000 },
} as const satisfies Record<string, TaskTimeout>;

export type TaskName = keyof typeof TASK_TIMEOUTS;

/** Thời gian chờ cho tác vụ stream (/summary). */
export interface StreamTaskTimeout {
  firstChunkTimeoutMs: number;
  fallbackFirstChunkTimeoutMs?: number;
  totalTimeoutMs: number;
}

export const STREAM_TIMEOUTS = {
  /** /summary: chờ chữ đầu tiên 15 giây (model main), 12 giây (model fast); cả stream tối đa 45 giây. */
  summary: {
    firstChunkTimeoutMs: 15_000,
    fallbackFirstChunkTimeoutMs: 12_000,
    totalTimeoutMs: 45_000,
  },
} as const satisfies Record<string, StreamTaskTimeout>;
