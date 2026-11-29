import type { ErrorResponse } from '@cv-assist/cv-schema';
import type { ErrorRequestHandler, RequestHandler } from 'express';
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

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND'));
};

export interface ErrorHandlerOptions {
  logger: Logger;
  /** Chỉ bật ở môi trường dev: in stack của lỗi không lường trước ra stderr. */
  printUnexpectedStack: boolean;
}

/**
 * Trả lỗi theo định dạng chung. Log chỉ chứa mã lỗi và tên lỗi, KHÔNG chứa message
 * hay object lỗi gốc (có thể mang dữ liệu người dùng).
 */
export function errorHandler(options: ErrorHandlerOptions): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const appError = toAppError(error);
    if (appError.status >= 500) {
      options.logger.error('request_failed', {
        requestId: res.locals.requestId,
        route: req.originalUrl.split('?')[0] ?? '',
        httpStatus: appError.status,
        errorCode: appError.code,
        errorName: error instanceof Error ? error.name : typeof error,
      });
      if (
        options.printUnexpectedStack &&
        appError.code === 'INTERNAL_ERROR' &&
        error instanceof Error
      )
        console.error(error.stack);
    }
    const body: ErrorResponse = {
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details ? { details: appError.details } : {}),
      },
    };
    res.status(appError.status).json(body);
  };
}
