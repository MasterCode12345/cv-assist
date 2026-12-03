import { ERROR_HTTP_STATUS, ERROR_MESSAGES_VI, type ErrorCode } from '@cv-assist/cv-schema';

/** Lỗi có mã, trả về client dạng { error: { code, message, details? } }. */
export class AppError extends Error {
  override readonly name: string = 'AppError';

  constructor(
    readonly code: ErrorCode,
    message?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message ?? ERROR_MESSAGES_VI[code]);
  }

  get status(): number {
    return ERROR_HTTP_STATUS[this.code];
  }
}
