import { APICallError } from 'ai';

/**
 * Retry khi provider quá tải / chạm giới hạn mỗi phút. Tự viết (thay cho maxRetries của AI SDK)
 * để: đọc thời gian chờ provider đề xuất, dừng sớm khi chờ quá lâu, và cấu hình được trong test.
 */
export interface RetryPolicy {
  /** Số lần thử lại tối đa (không tính lần gọi đầu). */
  maxRetries: number;
  baseDelayMs: number;
  /** Provider bảo chờ lâu hơn mức này thì không thử lại nữa (trả lỗi ngay cho người dùng). */
  maxDelayMs: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 2,
  baseDelayMs: 1000,
  maxDelayMs: 8000,
};

/** 429: quá giới hạn; 503: quá tải; 529: Anthropic "overloaded". */
const BUSY_STATUSES = new Set([429, 503, 529]);
const TRANSIENT_STATUSES = new Set([500, 502, 504]);

export interface ProviderErrorInfo {
  status?: number;
  /** Provider báo quá tải / quá giới hạn lượt. */
  busy: boolean;
  retryable: boolean;
  retryAfterMs?: number;
}

export function classifyProviderError(error: unknown): ProviderErrorInfo {
  if (!APICallError.isInstance(error)) return { busy: false, retryable: false };
  const status = error.statusCode;
  const busy = status !== undefined && BUSY_STATUSES.has(status);
  const retryable =
    busy ||
    (status !== undefined && TRANSIENT_STATUSES.has(status)) ||
    (status === undefined && error.isRetryable);
  const retryAfterMs = parseRetryAfterMs(error.responseHeaders, error.responseBody);
  return { status, busy, retryable, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) };
}

/**
 * Thời gian chờ provider đề xuất: header retry-after-ms / retry-after (giây hoặc ngày giờ),
 * hoặc "retryDelay": "17s" trong body lỗi của Gemini. Chỉ đọc đúng con số này từ body.
 */
export function parseRetryAfterMs(
  headers: Record<string, string> | undefined,
  body: string | undefined,
  now: number = Date.now(),
): number | undefined {
  const lower = Object.fromEntries(
    Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
  );
  const ms = Number(lower['retry-after-ms']);
  if (lower['retry-after-ms'] && Number.isFinite(ms) && ms >= 0) return ms;
  const retryAfter = lower['retry-after'];
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const at = Date.parse(retryAfter);
    if (Number.isFinite(at)) return Math.max(0, at - now);
  }
  const match = body ? /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body) : null;
  if (match?.[1]) return Number(match[1]) * 1000;
  return undefined;
}

/** Lỗi cuối cùng sau khi đã thử lại, kèm số lần đã gọi. */
export class RetryFailure extends Error {
  override readonly name = 'RetryFailure';
  constructor(
    override readonly cause: unknown,
    readonly attempts: number,
  ) {
    super('Provider call failed after retries');
  }
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface RetryOptions {
  signal?: AbortSignal;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  onRetry?: (info: { attempt: number; delayMs: number; status?: number }) => void;
}

/** Chạy `fn`; lỗi quá tải/tạm thời thì thử lại tối đa `policy.maxRetries` lần với backoff. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  policy: RetryPolicy,
  options: RetryOptions = {},
): Promise<{ value: T; attempts: number }> {
  const sleep = options.sleep ?? abortableSleep;
  const random = options.random ?? Math.random;
  for (let attempt = 0; ; attempt++) {
    try {
      return { value: await fn(), attempts: attempt + 1 };
    } catch (error) {
      const info = classifyProviderError(error);
      const canRetry = info.retryable && attempt < policy.maxRetries && !options.signal?.aborted;
      if (!canRetry) throw new RetryFailure(error, attempt + 1);
      if (info.retryAfterMs !== undefined && info.retryAfterMs > policy.maxDelayMs) {
        // Provider bảo chờ quá lâu (ví dụ hết lượt mỗi phút): báo lỗi ngay, không giữ người dùng chờ
        throw new RetryFailure(error, attempt + 1);
      }
      const backoff = Math.min(policy.baseDelayMs * 2 ** attempt, policy.maxDelayMs);
      const jitter = Math.round(random() * policy.baseDelayMs * 0.25);
      const delayMs = Math.max(backoff + jitter, info.retryAfterMs ?? 0);
      options.onRetry?.({
        attempt: attempt + 1,
        delayMs,
        ...(info.status ? { status: info.status } : {}),
      });
      try {
        await sleep(delayMs, options.signal);
      } catch {
        throw new RetryFailure(error, attempt + 1);
      }
    }
  }
}
