import type { AiStatusResponse } from '@cv-assist/cv-schema';
import express, { type Router } from 'express';
import { buildOpenApiDocument } from '../openapi/document.js';
import { setQuotaHeaders } from '../services/quota.js';
import { beginAiRequest, requireAi } from './ai-request.js';
import { aiDraftHandler } from './draft.js';
import { parseHandler, parseUpload } from './parse/handler.js';
import { reviewHandler } from './review.js';
import { rewriteBulletsHandler } from './rewrite-bullets.js';
import { summaryHandler } from './summary.js';
import type { FeatureDeps } from './deps.js';
import { feedbackHandler } from './feedback.js';
import { improveTextHandler } from './improve-text.js';
import { matchHandler } from './match.js';
import { skillsHandler } from './skills.js';
import { translateCvHandler } from './translate-cv.js';

/** Giới hạn body JSON cho các endpoint AI. */
export const JSON_BODY_LIMIT = '256kb';

/** Các route /api/cv-ai/*. requireUserId đã chạy ở tầng /api. */
export function createCvAiRouter(deps: FeatureDeps): Router {
  const router = express.Router();
  const jsonBody = express.json({ limit: JSON_BODY_LIMIT });
  let openApiDocument: unknown;

  // Trả luôn số lượt còn lại để giao diện hiện "Còn N lượt" ngay khi mở trình soạn
  router.get('/status', async (_req, res) => {
    let quota: AiStatusResponse['quota'] = null;
    if (deps.ai) {
      try {
        const remaining = await deps.quota.remaining(res.locals.userId ?? '');
        quota = { limit: deps.quotaLimit, remaining };
        setQuotaHeaders(res, quota.limit, quota.remaining);
      } catch (error) {
        // Không đọc được số lượt thì vẫn trả trạng thái; các nút AI vẫn hiện
        deps.logger.warn('cv_ai_quota_read_failed', {
          errorName: error instanceof Error ? error.name : 'unknown',
        });
      }
    }
    const body: AiStatusResponse = { aiEnabled: deps.ai !== null, quota, freeTier: deps.freeTier };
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
  router.post(
    '/review',
    beginAiRequest('review', deps),
    requireAi(deps),
    jsonBody,
    reviewHandler(deps),
  );
  router.post(
    '/match',
    beginAiRequest('match', deps),
    requireAi(deps),
    jsonBody,
    matchHandler(deps),
  );
  router.post(
    '/translate-cv',
    beginAiRequest('translate-cv', deps),
    requireAi(deps),
    jsonBody,
    translateCvHandler(deps),
  );
  // multipart (file + consent): body KHÔNG đi qua express.json; multer giữ file trong bộ nhớ
  router.post(
    '/parse',
    beginAiRequest('parse', deps),
    requireAi(deps),
    parseUpload,
    parseHandler(deps),
  );
  router.post('/feedback', requireAi(deps), express.json({ limit: '16kb' }), feedbackHandler(deps));

  return router;
}
