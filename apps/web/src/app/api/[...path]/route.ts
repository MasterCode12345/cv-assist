import { ERROR_HTTP_STATUS, type ErrorResponse } from '@cv-assist/cv-schema';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ApiConfigError,
  DEMO_USER_COOKIE,
  DEMO_USER_COOKIE_MAX_AGE,
  apiFetch,
  isValidDemoUserId,
  newDemoUserId,
} from '@/lib/server/api';

/*
 * BFF: trình duyệt gọi /api/cv-ai/* và /api/cv-drafts/* (cùng origin, không mang khóa);
 * route handler này chuyển tiếp sang apps/api, gắn x-api-key và x-user-id ở phía server.
 * Body và response được chuyển nguyên dạng stream (stream NDJSON của /summary hiện chữ dần).
 */

export const dynamic = 'force-dynamic';

const ALLOWED_ROOTS = new Set(['cv-ai', 'cv-drafts']);
/** Đủ cho file CV 5 MB ở Phase 3 (multipart có thêm phần đầu). */
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const FORWARD_REQUEST_HEADERS = ['content-type', 'accept'];
const FORWARD_RESPONSE_HEADERS = ['content-type', 'retry-after', 'cache-control'];

function errorJson(status: number, code: ErrorResponse['error']['code'], message: string) {
  const body: ErrorResponse = { error: { code, message } };
  return NextResponse.json(body, { status });
}

async function proxy(request: NextRequest, ctx: RouteContext<'/api/[...path]'>) {
  const { path } = await ctx.params;
  if (!ALLOWED_ROOTS.has(path[0] ?? '') || path.some((p) => p === '..' || p === '.' || p === '')) {
    return errorJson(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên yêu cầu.');
  }
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) {
    return errorJson(413, 'INPUT_TOO_LONG', 'Nội dung quá lớn.');
  }

  // Người dùng ẩn danh của bản demo: tạo cookie nếu chưa có
  const existing = request.cookies.get(DEMO_USER_COOKIE)?.value;
  const userId = isValidDemoUserId(existing) ? existing : newDemoUserId();

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';

  let upstream: Response;
  try {
    upstream = await apiFetch(
      `/api/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`,
      {
        method: request.method,
        userId,
        headers,
        body: hasBody ? request.body : null,
        signal: request.signal,
      },
    );
  } catch (error) {
    if (error instanceof ApiConfigError) {
      console.error(error.message);
      return errorJson(
        500,
        'INTERNAL_ERROR',
        'Máy chủ demo chưa được cấu hình kết nối tới cv-assist.',
      );
    }
    return errorJson(
      ERROR_HTTP_STATUS.AI_PROVIDER_ERROR,
      'INTERNAL_ERROR',
      'Không kết nối được dịch vụ cv-assist. Vui lòng thử lại sau.',
    );
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, name) => {
    if (FORWARD_RESPONSE_HEADERS.includes(name) || name.startsWith('x-cv-ai-')) {
      responseHeaders.set(name, value);
    }
  });
  if (responseHeaders.get('content-type')?.includes('ndjson')) {
    responseHeaders.set('cache-control', 'no-cache, no-transform');
    responseHeaders.set('x-accel-buffering', 'no');
  }

  const response = new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
  if (existing !== userId) {
    response.cookies.set(DEMO_USER_COOKIE, userId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: DEMO_USER_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
