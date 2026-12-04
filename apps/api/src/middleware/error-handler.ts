import type { ErrorResponse } from '@cv-assist/cv-schema';
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import type { Logger } from '../lib/logger.js';

/** Lỗi do body-parser của Express sinh ra (JSON sai, body quá lớn…). */
interface HttpParserError {
  type?: string;
  status?: number;
}

function isParserError(error: unknown): error is HttpParserError {
  return typeof error === 'object' && error !== null && 'type' in error && 'status' in error;
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError('VALIDATION_ERROR', undefined, {
      issues: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
  }
  if (isParserError(error)) {
    if (error.type === 'entity.too.large') return new AppError('INPUT_TOO_LONG');
    if (error.type === 'entity.parse.failed')
      return new AppError('VALIDATION_ERROR', 'Body không phải JSON hợp lệ.');
    if (typeof error.status === 'number' && error.status >= 400 && error.status < 500)
      return new AppError('VALIDATION_ERROR');
  }
  return new AppError('INTERNAL_ERROR');
}

/**
 * Stack để in khi phát triển, BỎ message: message của lỗi có thể chứa dữ liệu người dùng (lỗi query
 * của drizzle ghi cả tham số, tức nội dung CV). Chỉ giữ tên lỗi và các dòng "at …".
 */
export function stackWithoutMessage(error: Error): string {
  const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at\s/u.test(line));
  return [error.name, ...frames].join('\n');
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND'));
};

export interface ErrorHandlerOptions {
  logger: Logger;
  /** Chỉ bật ở môi trường dev: in stack của lỗi không lường trước ra stderr. */
  printUnexpectedStack: boolean;
  /** Chạy trước khi trả lỗi (ví dụ ghi dòng cv_ai_requests, đặt header). Lỗi trong hook bị bỏ qua. */
  beforeRespond?: (res: Response, appError: AppError, original: unknown) => Promise<void>;
}

/**
 * Trả lỗi theo định dạng chung. Log chỉ chứa mã lỗi và tên lỗi, KHÔNG chứa message
 * hay object lỗi gốc (có thể mang dữ liệu người dùng hoặc prompt).
 */
export function errorHandler(options: ErrorHandlerOptions): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    if (res.headersSent) {
      // Đang stream (ví dụ /summary) thì không trả JSON được nữa. Không chuyển cho handler mặc định
      // của Express vì nó in nguyên object lỗi ra stderr: chỉ log meta rồi đóng kết nối.
      options.logger.error('request_failed_after_headers', {
        requestId: res.locals.requestId,
        route: req.originalUrl.split('?')[0] ?? '',
        errorName: error instanceof Error ? error.name : typeof error,
      });
      res.destroy();
      return;
    }
    const appError = toAppError(error);
    if (appError.status >= 500 && appError.code === 'INTERNAL_ERROR') {
      options.logger.error('request_failed', {
        requestId: res.locals.requestId,
        route: req.originalUrl.split('?')[0] ?? '',
        httpStatus: appError.status,
        errorCode: appError.code,
        errorName: error instanceof Error ? error.name : typeof error,
      });
      if (options.printUnexpectedStack && error instanceof Error) {
        console.error(stackWithoutMessage(error));
      }
    }
    const body: ErrorResponse = {
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details ? { details: appError.details } : {}),
      },
    };
    const respond = () => {
      if (!res.headersSent) res.status(appError.status).json(body);
    };
    if (!options.beforeRespond) {
      respond();
      return;
    }
    options
      .beforeRespond(res, appError, error)
      .catch(() => undefined)
      .finally(respond);
  };
}
