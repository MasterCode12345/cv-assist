import type { AiStatusResponse } from '@cv-assist/cv-schema';
import express, { type Router } from 'express';
import { buildOpenApiDocument } from '../openapi/document.js';
import { beginAiRequest, requireAi } from './ai-request.js';
import { aiDraftHandler } from './draft.js';
import { rewriteBulletsHandler } from './rewrite-bullets.js';
import { summaryHandler } from './summary.js';
import type { FeatureDeps } from './deps.js';
import { feedbackHandler } from './feedback.js';
import { improveTextHandler } from './improve-text.js';
import { skillsHandler } from './skills.js';

/** Giới hạn body JSON cho các endpoint AI. */
export const JSON_BODY_LIMIT = '256kb';

/** Các route /api/cv-ai/*. requireUserId đã chạy ở tầng /api. */
export function createCvAiRouter(deps: FeatureDeps): Router {
  const router = express.Router();
  const jsonBody = express.json({ limit: JSON_BODY_LIMIT });
  let openApiDocument: unknown;

  router.get('/status', (_req, res) => {
    const body: AiStatusResponse = { aiEnabled: deps.ai !== null };
    res.json(body);
  });

  router.get('/openapi.json', (_req, res) => {
    openApiDocument ??= buildOpenApiDocument();
    res.json(openApiDocument);
  });

  // beginAiRequest đứng đầu để MỌI kết cục (kể cả AI tắt, body sai) đều ghi đúng một dòng log
  router.post(
    '/skills',
    beginAiRequest('skills', deps),
    requireAi(deps),
    jsonBody,
    skillsHandler(deps),
  );
  router.post(
    '/improve-text',
    beginAiRequest('improve-text', deps),
    requireAi(deps),
    jsonBody,
    improveTextHandler(deps),
  );
  router.post(
    '/draft',
    beginAiRequest('draft', deps),
    requireAi(deps),
    jsonBody,
    aiDraftHandler(deps),
  );
  router.post(
    '/summary',
    beginAiRequest('summary', deps),
    requireAi(deps),
    jsonBody,
    summaryHandler(deps),
  );
  router.post(
    '/rewrite-bullets',
    beginAiRequest('rewrite-bullets', deps),
    requireAi(deps),
    jsonBody,
    rewriteBulletsHandler(deps),
  );
  router.post('/feedback', requireAi(deps), express.json({ limit: '16kb' }), feedbackHandler(deps));

  return router;
}
