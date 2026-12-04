import type { HealthResponse } from '@cv-assist/cv-schema';
import express, { type Express } from 'express';
import { AiFailure } from './ai/errors.js';
import type { AiGateway } from './ai/gateway.js';
import type { Env } from './config/env.js';
import { recordAiRequest } from './features/ai-request.js';
import { createCvAiRouter } from './features/cv-ai-router.js';
import type { FeatureDeps } from './features/deps.js';
import { createAdminRouter } from './features/admin.js';
import { createDraftsRouter } from './features/drafts.js';
import type { Logger } from './lib/logger.js';
import { requireApiKey, requireUserId } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { httpLogger, requestId } from './middleware/request-context.js';
import { createQuotaService, setQuotaHeaders } from './services/quota.js';
import type { StatsStore } from './services/stats.js';
import type { Stores } from './services/stores.js';

export interface AppDeps {
  env: Pick<
    Env,
    'NODE_ENV' | 'CV_AI_SERVICE_API_KEY' | 'CV_AI_DAILY_LIMIT_PER_USER' | 'CV_AI_CACHE_TTL_DAYS'
  > &
    Partial<
      Pick<Env, 'CV_AI_PARSE_MAX_PAGES' | 'CV_AI_FREE_TIER' | 'CV_ADMIN_KEY' | 'CV_AI_PROVIDER'>
    >;
  logger: Logger;
  /** Kiểm tra kết nối database cho /health. */
  checkDb: () => Promise<boolean>;
  stores: Stores;
  /** null khi CV_AI_ENABLED=false. */
  ai: AiGateway | null;
  /** Thống kê cho /admin/cv-ai/stats (chỉ bật khi có CV_ADMIN_KEY). */
  stats?: StatsStore;
  /** Đồng hồ (test có thể thay để kiểm tra mốc nửa đêm giờ Việt Nam). */
  now?: () => Date;
}

export function createApp(deps: AppDeps): Express {
  const limit = deps.env.CV_AI_DAILY_LIMIT_PER_USER;
  const featureDeps: FeatureDeps = {
    stores: deps.stores,
    logger: deps.logger,
    ai: deps.ai,
    quota: createQuotaService(deps.stores.quota, {
      limit,
      ...(deps.now ? { now: deps.now } : {}),
    }),
    quotaLimit: limit,
    cacheTtlDays: deps.env.CV_AI_CACHE_TTL_DAYS,
    parseMaxPages: deps.env.CV_AI_PARSE_MAX_PAGES ?? 5,
    freeTier: deps.env.CV_AI_FREE_TIER ?? false,
    mockProvider:
      deps.env.CV_AI_PROVIDER === 'mock' || deps.ai?.describe('main').provider === 'mock',
  };

  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(httpLogger(deps.logger));
  // /admin/*: khóa quản trị riêng (x-admin-key), không nhận khóa dịch vụ
  app.use(
    '/admin',
    createAdminRouter({
      adminKey: deps.stats ? deps.env.CV_ADMIN_KEY : undefined,
      stats: deps.stats ?? { query: () => Promise.reject(new Error('Chưa có StatsStore.')) },
      now: deps.now ?? (() => new Date()),
    }),
  );
  // Mọi request còn lại, kể cả /health, đều phải có x-api-key (service-to-service)
  app.use(requireApiKey(deps.env.CV_AI_SERVICE_API_KEY));

  app.get('/health', async (_req, res) => {
    const dbOk = await deps.checkDb();
    const body: HealthResponse = { status: dbOk ? 'ok' : 'degraded', db: dbOk ? 'ok' : 'error' };
    res.status(dbOk ? 200 : 503).json(body);
  });

  const api = express.Router();
  api.use(requireUserId);
  api.use('/cv-ai', createCvAiRouter(featureDeps));
  api.use('/cv-drafts', createDraftsRouter(featureDeps));
  app.use('/api', api);

  app.use(notFound);
  app.use(
    errorHandler({
      logger: deps.logger,
      printUnexpectedStack: deps.env.NODE_ENV === 'development',
      async beforeRespond(res, appError, original) {
        if (appError.code === 'RATE_LIMITED') setQuotaHeaders(res, limit, 0);
        const retryAfter = appError.details?.retryAfterSeconds;
        if (appError.code === 'AI_BUSY' && typeof retryAfter === 'number') {
          res.setHeader('Retry-After', String(retryAfter));
        }
        if (res.locals.aiRequest) {
          await recordAiRequest(res, featureDeps, {
            status: appError.code === 'RATE_LIMITED' ? 'rate_limited' : 'error',
            errorCode: appError.code,
            ...(original instanceof AiFailure
              ? {
                  attempts: original.meta.attempts,
                  errorName: original.meta.errorName,
                  ...(original.meta.model ? { model: original.meta.model } : {}),
                  fallbackFrom: original.meta.fallbackFrom ?? null,
                  ...(original.meta.providerStatus !== undefined
                    ? { providerStatus: original.meta.providerStatus }
                    : {}),
                }
              : {}),
          });
        }
      },
    }),
  );
  return app;
}
