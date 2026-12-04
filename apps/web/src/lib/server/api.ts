import 'server-only';
import { HEADERS } from '@cv-assist/cv-schema';
import { randomUUID } from 'node:crypto';

/*
 * Gọi apps/api từ PHÍA SERVER của Next.js (route handler BFF và server component).
 * Khóa dịch vụ (CV_AI_SERVICE_API_KEY) chỉ nằm ở đây, không bao giờ xuống trình duyệt.
 * Biến môi trường được nạp từ .env ở gốc repo bởi scripts/next.mjs (dev/start).
 */

/** Cookie chứa id người dùng ẩn danh của bản demo (chưa có đăng nhập). */
export const DEMO_USER_COOKIE = 'cv_demo_uid';
export const DEMO_USER_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** UUID; tiền tố `e2e-` dành cho kịch bản E2E (thống kê coi là dữ liệu thử nghiệm). */
const DEMO_USER_ID = /^(?:e2e-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isValidDemoUserId(value: string | undefined): value is string {
  return typeof value === 'string' && DEMO_USER_ID.test(value);
}

export function newDemoUserId(): string {
  return randomUUID();
}

export class ApiConfigError extends Error {
  override readonly name = 'ApiConfigError';
}

function config(): { baseUrl: string; apiKey: string } {
  const baseUrl = process.env.CV_AI_API_URL;
  const apiKey = process.env.CV_AI_SERVICE_API_KEY;
  if (!baseUrl || !apiKey) {
    throw new ApiConfigError('Thiếu CV_AI_API_URL hoặc CV_AI_SERVICE_API_KEY trong .env.');
  }
  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey };
}

export interface ApiFetchInit {
  method?: string;
  userId: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal;
}

/** Gọi apps/api với x-api-key và x-user-id. `path` bắt đầu bằng "/api/…". */
export function apiFetch(path: string, init: ApiFetchInit): Promise<Response> {
  const { baseUrl, apiKey } = config();
  const headers = new Headers(init.headers);
  headers.set(HEADERS.apiKey, apiKey);
  headers.set(HEADERS.userId, init.userId);
  const options: RequestInit & { duplex?: 'half' } = {
    method: init.method ?? 'GET',
    headers,
    cache: 'no-store',
    ...(init.signal ? { signal: init.signal } : {}),
  };
  if (init.body !== undefined && init.body !== null) {
    options.body = init.body;
    // Cần khi body là stream (chuyển tiếp nguyên body của request, kể cả file upload ở Phase 3)
    options.duplex = 'half';
  }
  return fetch(`${baseUrl}${path}`, options);
}
