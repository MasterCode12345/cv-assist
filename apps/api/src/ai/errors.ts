import type { ErrorCode } from '@cv-assist/cv-schema';
import {
  APICallError,
  JSONParseError,
  NoContentGeneratedError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  TypeValidationError,
} from 'ai';
import { AppError } from '../lib/errors.js';
import { classifyProviderError } from './retry.js';

export interface AiFailureMeta {
  attempts: number;
  providerStatus?: number;
  /** Tên lớp lỗi gốc (để log). Không bao giờ giữ message/body của lỗi gốc: có thể chứa prompt. */
  errorName: string;
  /** Model của lần gọi cuối cùng bị lỗi (model fast nếu đã tự chuyển). */
  model?: string;
  /** Model ban đầu, nếu lỗi xảy ra sau khi đã tự chuyển model. */
  fallbackFrom?: string;
}

/** Lỗi khi gọi model, đã đổi sang mã lỗi chung + câu tiếng Việt. */
export class AiFailure extends AppError {
  override readonly name: string = 'AiFailure';

  constructor(
    code: ErrorCode,
    readonly meta: AiFailureMeta,
    details?: Record<string, unknown>,
  ) {
    super(code, undefined, details);
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

export function toAiFailure(
  error: unknown,
  context: { timedOut: boolean; attempts: number },
): AiFailure {
  if (error instanceof AiFailure) return error;
  const errorName = error instanceof Error ? error.name : typeof error;
  const meta: AiFailureMeta = { attempts: context.attempts, errorName };

  if (context.timedOut || isAbortError(error)) return new AiFailure('AI_TIMEOUT', meta);

  if (APICallError.isInstance(error)) {
    const info = classifyProviderError(error);
    if (info.status !== undefined) meta.providerStatus = info.status;
    if (info.busy) {
      const details =
        info.retryAfterMs !== undefined
          ? { retryAfterSeconds: Math.ceil(info.retryAfterMs / 1000) }
          : undefined;
      return new AiFailure('AI_BUSY', meta, details);
    }
    return new AiFailure('AI_PROVIDER_ERROR', meta);
  }

  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    NoContentGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  ) {
    return new AiFailure('AI_OUTPUT_INVALID', meta);
  }
  return new AiFailure('AI_PROVIDER_ERROR', meta);
}
