import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/admin/ai/dang-nhap/route';
import { ADMIN_COOKIE } from '@/lib/server/admin';
import { adminLoginLimiter } from '@/lib/server/login-limit';

const PASSWORD = 'mat-khau-dung-123';

function login(password: string) {
  const body = new FormData();
  body.set('password', password);
  return new NextRequest('http://localhost:3000/admin/ai/dang-nhap', { method: 'POST', body });
}

/** Gọi route; các lần sai có chờ 800 ms, cho đồng hồ giả chạy qua. */
async function post(password: string) {
  const pending = POST(login(password));
  await vi.advanceTimersByTimeAsync(1000);
  const response = await pending;
  return {
    status: response.status,
    location: new URL(response.headers.get('location')!),
    cookie: response.cookies.get(ADMIN_COOKIE)?.value,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-04T09:00:00+07:00') });
  vi.stubEnv('ADMIN_PASSWORD', PASSWORD);
  vi.stubEnv('CV_ADMIN_KEY', 'khoa-quan-tri-thu');
  vi.stubEnv('CV_AI_API_URL', 'http://localhost:4000');
  adminLoginLimiter.reset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('POST /admin/ai/dang-nhap', () => {
  it('mật khẩu đúng → cookie phiên', async () => {
    const res = await post(PASSWORD);
    expect(res.status).toBe(303);
    expect(res.location.pathname).toBe('/admin/ai');
    expect(res.location.search).toBe('');
    expect(res.cookie).toMatch(/^\d+\./);
  });

  it('sai thì chờ 800 ms rồi báo loi=1, không có cookie', async () => {
    const pending = POST(login('sai-mat-khau'));
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(799);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const response = await pending;
    expect(new URL(response.headers.get('location')!).searchParams.get('loi')).toBe('1');
    expect(response.cookies.get(ADMIN_COOKIE)).toBeUndefined();
  });

  it('sai 5 lần trong 15 phút → khóa: cả mật khẩu đúng cũng không vào được, hết 15 phút thì mở', async () => {
    for (let i = 1; i <= 4; i++) {
      expect((await post(`sai-lan-${i}`)).location.searchParams.get('loi')).toBe('1');
    }
    expect((await post('sai-lan-5')).location.searchParams.get('loi')).toBe('khoa');

    const locked = await post(PASSWORD);
    expect(locked.location.searchParams.get('loi')).toBe('khoa');
    expect(locked.cookie).toBeUndefined();
    expect(adminLoginLimiter.blockedFor()).toBeGreaterThan(0);

    vi.advanceTimersByTime(15 * 60_000);
    const open = await post(PASSWORD);
    expect(open.location.search).toBe('');
    expect(open.cookie).toBeDefined();
  });

  it('khi đang khóa không kiểm mật khẩu và không chờ', async () => {
    for (let i = 0; i < 5; i++) adminLoginLimiter.fail();
    const response = await POST(login(PASSWORD));
    expect(new URL(response.headers.get('location')!).searchParams.get('loi')).toBe('khoa');
  });

  it('đăng nhập đúng xóa các lần sai trước đó', async () => {
    for (let i = 0; i < 4; i++) await post('sai');
    expect((await post(PASSWORD)).cookie).toBeDefined();
    for (let i = 0; i < 4; i++) {
      expect((await post('sai')).location.searchParams.get('loi')).toBe('1');
    }
  });
});
