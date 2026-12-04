import { NextResponse, type NextRequest } from 'next/server';
import {
  ADMIN_COOKIE,
  ADMIN_COOKIE_PATH,
  ADMIN_SESSION_SECONDS,
  adminConfig,
  checkAdminPassword,
  createAdminSession,
} from '@/lib/server/admin';

export const dynamic = 'force-dynamic';

/** Đăng nhập trang /admin/ai bằng ADMIN_PASSWORD; sai thì chờ một chút để chậm việc dò mật khẩu. */
export async function POST(request: NextRequest) {
  const config = adminConfig();
  const back = new URL('/admin/ai', request.url);
  if (!config) return NextResponse.redirect(back, 303);

  const form = await request.formData().catch(() => null);
  const password = form?.get('password');
  if (typeof password !== 'string' || !checkAdminPassword(password, config)) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    back.searchParams.set('loi', '1');
    return NextResponse.redirect(back, 303);
  }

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
