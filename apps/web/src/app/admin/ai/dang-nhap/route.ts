import { NextResponse, type NextRequest } from 'next/server';
import {
  ADMIN_COOKIE,
  ADMIN_COOKIE_PATH,
  ADMIN_SESSION_SECONDS,
  adminConfig,
  checkAdminPassword,
  createAdminSession,
} from '@/lib/server/admin';
import { adminLoginLimiter } from '@/lib/server/login-limit';

export const dynamic = 'force-dynamic';

/** Chờ sau mỗi lần nhập sai, để chậm việc dò mật khẩu. */
const WRONG_PASSWORD_DELAY_MS = 800;

/**
 * Đăng nhập trang /admin/ai bằng ADMIN_PASSWORD. Sai thì chờ một chút; sai quá 5 lần trong 15 phút
 * thì khóa đăng nhập (không kiểm mật khẩu, kể cả mật khẩu đúng) cho tới khi hết khóa.
 */
export async function POST(request: NextRequest) {
  const config = adminConfig();
  const back = new URL('/admin/ai', request.url);
  if (!config) return NextResponse.redirect(back, 303);

  if (adminLoginLimiter.blockedFor() > 0) {
    back.searchParams.set('loi', 'khoa');
    return NextResponse.redirect(back, 303);
  }

  const form = await request.formData().catch(() => null);
  const password = form?.get('password');
  if (typeof password !== 'string' || !checkAdminPassword(password, config)) {
    adminLoginLimiter.fail();
    await new Promise((resolve) => setTimeout(resolve, WRONG_PASSWORD_DELAY_MS));
    back.searchParams.set('loi', adminLoginLimiter.blockedFor() > 0 ? 'khoa' : '1');
    return NextResponse.redirect(back, 303);
  }

  adminLoginLimiter.reset();
  const response = NextResponse.redirect(back, 303);
  response.cookies.set(ADMIN_COOKIE, createAdminSession(config), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: ADMIN_COOKIE_PATH,
    maxAge: ADMIN_SESSION_SECONDS,
  });
  return response;
}
