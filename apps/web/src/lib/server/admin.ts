import 'server-only';
import {
  AdminStatsResponseSchema,
  ErrorResponseSchema,
  HEADERS,
  type AdminStatsResponse,
} from '@cv-assist/cv-schema';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/*
 * Trang /admin/ai của bản demo: mật khẩu đơn giản (ADMIN_PASSWORD) → cookie phiên ký HMAC.
 * Trang gọi GET /admin/cv-ai/stats của apps/api TỪ PHÍA SERVER với CV_ADMIN_KEY (header x-admin-key);
 * khóa và mật khẩu không bao giờ xuống trình duyệt. vnejob dùng hệ đăng nhập quản trị của họ
 * và chỉ cần gọi endpoint với CV_ADMIN_KEY.
 */

export const ADMIN_COOKIE = 'cv_admin_session';
export const ADMIN_COOKIE_PATH = '/admin';
/** Phiên hết hạn sau 8 giờ. */
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
/** Mật khẩu ngắn hơn mức này coi như chưa đặt. */
const MIN_PASSWORD_LENGTH = 8;

interface AdminConfig {
  password: string;
  adminKey: string;
  baseUrl: string;
}

/** null nếu chưa cấu hình đủ (trang hiện hướng dẫn bật). */
export function adminConfig(): AdminConfig | null {
  const password = process.env.ADMIN_PASSWORD ?? '';
  const adminKey = process.env.CV_ADMIN_KEY ?? '';
  const baseUrl = process.env.CV_AI_API_URL ?? '';
  if (password.length < MIN_PASSWORD_LENGTH || !adminKey || !baseUrl) return null;
  return { password, adminKey, baseUrl: baseUrl.replace(/\/$/, '') };
}

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest();

/** So mật khẩu theo thời gian cố định. */
export function checkAdminPassword(input: string, config: AdminConfig): boolean {
  return timingSafeEqual(sha256(input), sha256(config.password));
}

/** Khóa ký phiên đổi theo mật khẩu và CV_ADMIN_KEY: đổi một trong hai thì mọi phiên cũ hết hiệu lực. */
const sign = (expiresAt: number, config: AdminConfig) =>
  createHmac('sha256', sha256(`cv-admin-session\0${config.password}\0${config.adminKey}`))
    .update(String(expiresAt))
    .digest('base64url');

export function createAdminSession(config: AdminConfig, now = Date.now()): string {
  const expiresAt = Math.floor(now / 1000) + ADMIN_SESSION_SECONDS;
  return `${expiresAt}.${sign(expiresAt, config)}`;
}

export function verifyAdminSession(
  token: string | undefined,
  config: AdminConfig,
  now = Date.now(),
): boolean {
  const match = /^(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(token ?? '');
  if (!match) return false;
  const expiresAt = Number(match[1]);
  if (expiresAt * 1000 <= now) return false;
  const expected = Buffer.from(sign(expiresAt, config));
  const provided = Buffer.from(match[2]!);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export type AdminStatsResult =
  { ok: true; data: AdminStatsResponse } | { ok: false; message: string };

/** Gọi apps/api lấy thống kê; lỗi trả câu tiếng Việt (không kèm khóa hay chi tiết kỹ thuật). */
export async function fetchAdminStats(
  config: AdminConfig,
  filters: { from?: string; to?: string; feature?: string; includeTest?: boolean },
): Promise<AdminStatsResult> {
  const params = new URLSearchParams();
  for (const name of ['from', 'to', 'feature'] as const) {
    const value = filters[name];
    if (value) params.set(name, value);
  }
  if (filters.includeTest) params.set('includeTest', 'true');
  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}/admin/cv-ai/stats?${params}`, {
      headers: { [HEADERS.adminKey]: config.adminKey },
      cache: 'no-store',
    });
  } catch {
    return { ok: false, message: 'Không kết nối được dịch vụ cv-assist. Vui lòng thử lại sau.' };
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    const parsed = AdminStatsResponseSchema.safeParse(body);
    if (parsed.success) return { ok: true, data: parsed.data };
    return { ok: false, message: 'Dịch vụ cv-assist trả số liệu không đúng định dạng.' };
  }
  const error = ErrorResponseSchema.safeParse(body);
  if (res.status === 401 || res.status === 404) {
    return {
      ok: false,
      message:
        'apps/api từ chối khóa quản trị: kiểm tra CV_ADMIN_KEY ở .env giống nhau cho cả api và web, rồi khởi động lại.',
    };
  }
  return { ok: false, message: error.success ? error.data.error.message : 'Đã có lỗi xảy ra.' };
}
