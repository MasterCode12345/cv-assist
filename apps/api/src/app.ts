import type { AiStatusResponse, HealthResponse } from '@cv-assist/cv-schema';
import express, { type Express } from 'express';
import type { Env } from './config/env.js';
import type { Logger } from './lib/logger.js';
import { requireApiKey, requireUserId } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { httpLogger, requestId } from './middleware/request-context.js';

export interface AppDeps {
  env: Pick<Env, 'NODE_ENV' | 'CV_AI_SERVICE_API_KEY' | 'CV_AI_ENABLED'>;
  logger: Logger;
  /** Kiểm tra kết nối database cho /health. */
  checkDb: () => Promise<boolean>;
}

/** Giới hạn body JSON cho mọi endpoint (upload file dùng giới hạn riêng ở Phase 3). */
export const JSON_BODY_LIMIT = '256kb';

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(httpLogger(deps.logger));
  // Mọi request, kể cả /health, đều phải có x-api-key (service-to-service)
  app.use(requireApiKey(deps.env.CV_AI_SERVICE_API_KEY));

  app.get('/health', async (_req, res) => {
    const dbOk = await deps.checkDb();
    const body: HealthResponse = { status: dbOk ? 'ok' : 'degraded', db: dbOk ? 'ok' : 'error' };
    res.status(dbOk ? 200 : 503).json(body);
  });

  const api = express.Router();
  api.use(requireUserId);
  api.use(express.json({ limit: JSON_BODY_LIMIT }));

  api.get('/cv-ai/status', (_req, res) => {
    const body: AiStatusResponse = { aiEnabled: deps.env.CV_AI_ENABLED };
    res.json(body);
  });

  app.use('/api', api);
  app.use(notFound);
  app.use(
    errorHandler({
      logger: deps.logger,
      printUnexpectedStack: deps.env.NODE_ENV === 'development',
    }),
  );
  return app;
}
