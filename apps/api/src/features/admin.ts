import { AdminStatsQuerySchema, AdminStatsResponseSchema, HEADERS } from '@cv-assist/cv-schema';
import express, { type Router } from 'express';
import { AppError } from '../lib/errors.js';
import { requireKey } from '../middleware/auth.js';
import { buildAdminStats, resolveStatsRange, type StatsStore } from '../services/stats.js';
import { checkResponse } from './respond.js';

/*
 * /admin/*: thống kê cho quản trị. Xác thực bằng CV_ADMIN_KEY (header x-admin-key), KHÔNG dùng
 * khóa dịch vụ: lộ khóa dịch vụ không xem được thống kê và ngược lại. Không đặt CV_ADMIN_KEY thì
 * mọi đường dẫn /admin/* trả 404. Response chỉ có số liệu meta, không có id người dùng.
 */

export interface AdminDeps {
  adminKey: string | undefined;
  stats: StatsStore;
  now: () => Date;
}

export function createAdminRouter(deps: AdminDeps): Router {
  const router = express.Router();
  const { adminKey } = deps;
  if (!adminKey) {
    router.use((_req, _res, next) => next(new AppError('NOT_FOUND')));
    return router;
  }
  router.use(requireKey(HEADERS.adminKey, adminKey));
  router.use((_req, res, next) => {
    res.setHeader('cache-control', 'no-store');
    next();
  });

  router.get('/cv-ai/stats', async (req, res) => {
    const parsed = AdminStatsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', undefined, {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    const range = resolveStatsRange(parsed.data, deps.now());
    const raw = await deps.stats.query(range);
    res.json(checkResponse(AdminStatsResponseSchema, buildAdminStats(raw, range)));
  });

  router.use((_req, _res, next) => next(new AppError('NOT_FOUND')));
  return router;
}
