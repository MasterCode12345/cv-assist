import type { AiFailure } from './errors.js';
import type { ModelTier } from './providers.js';

/*
 * Tự chuyển model: khi model main vẫn quá tải (503/429/529) sau các lần thử lại, hoặc hết thời gian
 * chờ, gateway gọi lại MỘT lần bằng model fast thay vì báo lỗi cho người dùng.
 * Chính sách dùng chung cho mọi endpoint AI (Phase 1 và các endpoint draft, summary,
 * rewrite-bullets của Phase 2, kể cả bản stream).
 */

/** Model dự phòng cho từng tier. Tier không có trong bảng thì không tự chuyển. */
export const FALLBACK_TIER: Partial<Record<ModelTier, ModelTier>> = { main: 'fast' };

/** Chỉ chuyển model khi lỗi do quá tải hoặc hết giờ; lỗi dữ liệu/cấu hình (400, schema sai…) thì không. */
export function shouldFallback(failure: AiFailure): boolean {
  return failure.code === 'AI_BUSY' || failure.code === 'AI_TIMEOUT';
}
