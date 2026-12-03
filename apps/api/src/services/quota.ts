import { HEADERS, rateLimitMessageVi } from '@cv-assist/cv-schema';
import type { Response } from 'express';
import { AppError } from '../lib/errors.js';
import { nextVnMidnight, vnDate } from '../lib/time.js';
import type { QuotaStore } from './stores.js';

export interface Reservation {
  userId: string;
  /** Ngày (giờ Việt Nam) của lượt đã giữ; dùng lại khi hoàn lượt, kể cả lúc qua nửa đêm. */
  day: string;
  limit: number;
  remaining: number;
}

export interface QuotaService {
  /** Giữ một lượt. Hết lượt thì ném AppError RATE_LIMITED (429) kèm câu tiếng Việt. */
  reserve(userId: string): Promise<Reservation>;
  release(reservation: Reservation): Promise<void>;
  /** Số lượt còn lại hôm nay (không giữ lượt). */
  remaining(userId: string): Promise<number>;
}

export function createQuotaService(
  store: QuotaStore,
  options: { limit: number; now?: () => Date },
): QuotaService {
  const now = options.now ?? (() => new Date());
  const limit = options.limit;

  return {
    async reserve(userId) {
      const at = now();
      const day = vnDate(at);
      const count = await store.reserve(userId, day, limit);
      if (count === null) {
        throw new AppError('RATE_LIMITED', rateLimitMessageVi(limit), {
          limit,
          remaining: 0,
          resetAt: nextVnMidnight(at).toISOString(),
        });
      }
      return { userId, day, limit, remaining: Math.max(0, limit - count) };
    },
    async release(reservation) {
      await store.release(reservation.userId, reservation.day);
    },
    async remaining(userId) {
      const used = await store.current(userId, vnDate(now()));
      return Math.max(0, limit - used);
    },
  };
}

export function setQuotaHeaders(res: Response, limit: number, remaining: number): void {
  res.setHeader(HEADERS.quotaLimit, String(limit));
  res.setHeader(HEADERS.quotaRemaining, String(remaining));
}
