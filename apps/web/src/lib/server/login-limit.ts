/*
 * Giới hạn số lần nhập sai mật khẩu /admin/ai: quá `maxFailures` lần sai trong `windowMs` thì khóa
 * đăng nhập (kể cả mật khẩu đúng) cho tới khi lần sai cũ nhất ra khỏi cửa sổ. Đếm CHUNG cho mọi
 * người gửi, không theo IP: IP lấy từ header (x-forwarded-for) giả được, nên đếm theo IP thì kẻ dò
 * chỉ cần đổi header. Đổi lại, người dò có thể làm quản trị viên bị khóa tối đa `windowMs`.
 *
 * Bộ đếm nằm trong bộ nhớ của một tiến trình (bản demo chạy một tiến trình). Không import
 * 'server-only' để test được trực tiếp; chỉ route đăng nhập và trang /admin/ai dùng.
 */

export interface LoginLimiter {
  /** Số mili giây còn bị khóa tại `now`; 0 là chưa khóa. */
  blockedFor(now?: number): number;
  /** Ghi một lần nhập sai. */
  fail(now?: number): void;
  /** Đăng nhập đúng: xóa các lần sai đã ghi. */
  reset(): void;
}

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60_000;

export function createLoginLimiter({
  maxFailures = LOGIN_MAX_FAILURES,
  windowMs = LOGIN_WINDOW_MS,
}: { maxFailures?: number; windowMs?: number } = {}): LoginLimiter {
  let failures: number[] = [];
  const prune = (now: number) => {
    failures = failures.filter((at) => now - at < windowMs);
  };
  return {
    blockedFor(now = Date.now()) {
      prune(now);
      if (failures.length < maxFailures) return 0;
      // Mở lại khi số lần sai trong cửa sổ xuống dưới maxFailures
      const unlockAt = failures[failures.length - maxFailures]! + windowMs;
      return Math.max(0, unlockAt - now);
    },
    fail(now = Date.now()) {
      prune(now);
      failures.push(now);
    },
    reset() {
      failures = [];
    },
  };
}

// Trang và route handler có thể nằm ở hai bundle khác nhau; giữ một bộ đếm chung qua globalThis.
const KEY = Symbol.for('cv-assist.admin-login-limiter');
const store = globalThis as typeof globalThis & { [KEY]?: LoginLimiter };

/** Bộ đếm dùng chung của trang /admin/ai. */
export const adminLoginLimiter: LoginLimiter = (store[KEY] ??= createLoginLimiter());
