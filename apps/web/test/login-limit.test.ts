import { describe, expect, it } from 'vitest';
import { createLoginLimiter } from '@/lib/server/login-limit';

const MINUTE = 60_000;

describe('createLoginLimiter', () => {
  it('4 lần sai chưa khóa; lần sai thứ 5 trong 15 phút thì khóa', () => {
    const limiter = createLoginLimiter();
    for (let i = 0; i < 4; i++) limiter.fail(i * MINUTE);
    expect(limiter.blockedFor(4 * MINUTE)).toBe(0);
    limiter.fail(4 * MINUTE);
    // Mở lại khi lần sai đầu tiên (phút 0) ra khỏi cửa sổ 15 phút
    expect(limiter.blockedFor(4 * MINUTE)).toBe(11 * MINUTE);
    expect(limiter.blockedFor(15 * MINUTE - 1)).toBe(1);
    expect(limiter.blockedFor(15 * MINUTE)).toBe(0);
  });

  it('các lần sai cách nhau hơn 15 phút không cộng dồn', () => {
    const limiter = createLoginLimiter();
    for (let i = 0; i < 10; i++) limiter.fail(i * 4 * MINUTE);
    // Trong 15 phút gần nhất chỉ có 4 lần sai (phút 24, 28, 32, 36)
    expect(limiter.blockedFor(36 * MINUTE)).toBe(0);
  });

  it('đăng nhập đúng (reset) xóa các lần sai', () => {
    const limiter = createLoginLimiter({ maxFailures: 2, windowMs: MINUTE });
    limiter.fail(0);
    limiter.fail(1);
    expect(limiter.blockedFor(2)).toBeGreaterThan(0);
    limiter.reset();
    expect(limiter.blockedFor(2)).toBe(0);
  });
});
