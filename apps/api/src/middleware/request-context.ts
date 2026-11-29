import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Logger } from '../lib/logger.js';

/** Gắn id cho mỗi request HTTP và trả về qua header x-request-id. */
export const requestId: RequestHandler = (_req, res, next) => {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader('x-request-id', id);
  next();
};

/** Log một dòng meta cho mỗi request: method, đường dẫn (không query), status, thời gian. */
export function httpLogger(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = performance.now();
    res.on('finish', () => {
      logger.info('http_request', {
        requestId: res.locals.requestId,
        method: req.method,
        route: req.originalUrl.split('?')[0] ?? '',
        httpStatus: res.statusCode,
        latencyMs: Math.round(performance.now() - startedAt),
      });
    });
    next();
  };
}
