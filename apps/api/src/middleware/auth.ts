import { createHash, timingSafeEqual } from 'node:crypto';
import { HEADERS, UserIdSchema } from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest();

/**
 * Header `header` phải khớp `expectedKey`. So sánh bằng timingSafeEqual trên giá trị băm
 * (cùng độ dài) để không lộ thông tin qua thời gian.
 */
export function requireKey(header: string, expectedKey: string): RequestHandler {
  const expected = sha256(expectedKey);
  return (req, _res, next) => {
    const provided = req.get(header);
    if (!provided || !timingSafeEqual(sha256(provided), expected)) {
      next(new AppError('UNAUTHORIZED'));
      return;
    }
    next();
  };
}

/** Xác thực service-to-service: header x-api-key phải khớp CV_AI_SERVICE_API_KEY. */
export function requireApiKey(expectedKey: string): RequestHandler {
  return requireKey(HEADERS.apiKey, expectedKey);
}

/** Bắt buộc header x-user-id (id người dùng phía bên gọi) cho các route /api/*. */
export const requireUserId: RequestHandler = (req, res, next) => {
  const parsed = UserIdSchema.safeParse(req.get(HEADERS.userId));
  if (!parsed.success) {
    next(new AppError('VALIDATION_ERROR', 'Thiếu hoặc sai định dạng header x-user-id.'));
    return;
  }
  res.locals.userId = parsed.data;
  next();
};
