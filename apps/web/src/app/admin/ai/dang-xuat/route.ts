import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, ADMIN_COOKIE_PATH } from '@/lib/server/admin';

export const dynamic = 'force-dynamic';

export function POST(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/admin/ai', request.url), 303);
  response.cookies.set(ADMIN_COOKIE, '', { path: ADMIN_COOKIE_PATH, maxAge: 0 });
  return response;
}
