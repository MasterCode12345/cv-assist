import {
  AiDraftResponseSchema,
  AiStatusResponseSchema,
  ERROR_MESSAGES_VI,
  ErrorResponseSchema,
  HEADERS,
  ImproveTextResponseSchema,
  MatchResponseSchema,
  PARSE_FORM_FIELDS,
  ParseResponseSchema,
  ReviewResponseSchema,
  RewriteBulletsResponseSchema,
  SkillsResponseSchema,
  SummaryStreamEventSchema,
  TranslateCvResponseSchema,
  type AiDraftRequest,
  type Cv,
  type ErrorCode,
  type ImproveTextRequest,
  type JobInput,
  type Language,
  type ParseResponse,
  type RewriteBulletsRequest,
  type SkillsRequestInput,
  type SummaryRequestInput,
} from '@cv-assist/cv-schema';
import type { z } from 'zod';

/*
 * Client gọi các endpoint AI qua BFF (mặc định cùng origin, đường dẫn /api/...).
 * Không phụ thuộc Next.js: team vnejob chép sang và đổi `baseUrl` (hoặc bọc transport riêng).
 * Mọi lỗi được đổi thành CvAiError với câu tiếng Việt hiển thị được cho người dùng.
 */

export class CvAiError extends Error {
  override readonly name = 'CvAiError';

  constructor(
    readonly code: ErrorCode | 'NETWORK_ERROR' | 'CANCELLED',
    message: string,
    readonly status: number,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const NETWORK_MESSAGE = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';

export interface CvAiClientOptions {
  baseUrl?: string;
  /** Gọi mỗi khi biết số lượt AI còn lại trong ngày (header x-cv-ai-quota-remaining). */
  onQuota?: (remaining: number, limit: number) => void;
}

export interface ParseProgress {
  /** 'upload': đang gửi file (có phần trăm) · 'processing': đã gửi xong, máy chủ đang bóc tách. */
  phase: 'upload' | 'processing';
  /** 0–100 khi đang gửi file; null khi trình duyệt không báo được tổng dung lượng. */
  percent: number | null;
}

export interface SummaryStreamResult {
  requestId: string;
  text: string;
  model: string;
  fallbackFrom: string | null;
}

export function createCvAiClient(options: CvAiClientOptions = {}) {
  const baseUrl = options.baseUrl ?? '/api';

  function readQuota(headers: Headers) {
    const remaining = headers.get(HEADERS.quotaRemaining);
    const limit = headers.get(HEADERS.quotaLimit);
    if (remaining !== null && limit !== null) options.onQuota?.(Number(remaining), Number(limit));
  }

  async function send(path: string, init: RequestInit): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, init);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new CvAiError('CANCELLED', 'Đã dừng.', 0);
      }
      throw new CvAiError('NETWORK_ERROR', NETWORK_MESSAGE, 0);
    }
    readQuota(res.headers);
    if (!res.ok) {
      const parsed = ErrorResponseSchema.safeParse(await res.json().catch(() => null));
      if (parsed.success) {
        const { code, message, details } = parsed.data.error;
        throw new CvAiError(code, message, res.status, details);
      }
      throw new CvAiError('INTERNAL_ERROR', ERROR_MESSAGES_VI.INTERNAL_ERROR, res.status);
    }
    return res;
  }

  async function postJson<S extends z.ZodType>(
    path: string,
    body: unknown,
    schema: S,
    signal?: AbortSignal,
  ): Promise<z.output<S>> {
    const res = await send(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) {
      throw new CvAiError('AI_OUTPUT_INVALID', ERROR_MESSAGES_VI.AI_OUTPUT_INVALID, res.status);
    }
    return parsed.data;
  }

  return {
    async status() {
      const res = await send('/cv-ai/status', { method: 'GET' });
      return AiStatusResponseSchema.parse(await res.json());
    },
    draft: (input: AiDraftRequest, signal?: AbortSignal) =>
      postJson('/cv-ai/draft', input, AiDraftResponseSchema, signal),
    skills: (input: SkillsRequestInput, signal?: AbortSignal) =>
      postJson('/cv-ai/skills', input, SkillsResponseSchema, signal),
    improveText: (input: ImproveTextRequest, signal?: AbortSignal) =>
      postJson('/cv-ai/improve-text', input, ImproveTextResponseSchema, signal),
    /**
     * "Nhận góp ý từ AI": điểm + các mục kiểm tra (bằng code, giống `reviewCv`) và 3–5 góp ý.
     * Một lần gọi = một lượt. Ảnh không dùng để chấm nên không gửi đi.
     */
    review: (cv: Cv, signal?: AbortSignal) =>
      postJson(
        '/cv-ai/review',
        { cv: { ...cv, basics: { ...cv.basics, image: '' } } },
        ReviewResponseSchema,
        signal,
      ),
    /**
     * "So với tin tuyển dụng": AI trích yêu cầu của tin (cache theo nội dung tin), CODE so với CV
     * (`matchCv`), kèm tối đa 3 gợi ý. Không ghi gì vào CV. Một lần so = 1 lượt.
     * `job`: hiện là `{ text }` (người dùng dán); sau này vnejob có thể truyền mã tin.
     */
    match: (cv: Cv, job: JobInput, signal?: AbortSignal) =>
      postJson(
        '/cv-ai/match',
        { cv: { ...cv, basics: { ...cv.basics, image: '' } }, job },
        MatchResponseSchema,
        signal,
      ),
    /**
     * "Dịch toàn bộ CV bằng AI" sang `to`. Kết quả từng ô kèm trạng thái kiểm tra; không ghi gì vào
     * CV (áp bằng `applyTranslation` sau khi người dùng duyệt). Một lần dịch = 1 lượt.
     */
    translateCv: (cv: Cv, to: Language, signal?: AbortSignal) =>
      postJson(
        '/cv-ai/translate-cv',
        { cv: { ...cv, basics: { ...cv.basics, image: '' } }, to },
        TranslateCvResponseSchema,
        signal,
      ),
    rewriteBullets: (
      input: Omit<RewriteBulletsRequest, 'title' | 'organization'> & {
        title?: string;
        organization?: string;
      },
      signal?: AbortSignal,
    ) => postJson('/cv-ai/rewrite-bullets', input, RewriteBulletsResponseSchema, signal),

    /** Stream mục tiêu nghề nghiệp: gọi onDelta với toàn bộ chữ đã nhận sau mỗi đoạn. */
    async summary(
      input: SummaryRequestInput,
      handlers: { onDelta: (textSoFar: string) => void; signal?: AbortSignal },
    ): Promise<SummaryStreamResult> {
      const res = await send('/cv-ai/summary', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
        ...(handlers.signal ? { signal: handlers.signal } : {}),
      });
      if (!res.body)
        throw new CvAiError('AI_INTERRUPTED', ERROR_MESSAGES_VI.AI_INTERRUPTED, res.status);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      let start: { requestId: string; model: string; fallbackFrom: string | null } | null = null;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline: number;
          while ((newline = buffer.indexOf('\n')) >= 0) {
            const parsed = SummaryStreamEventSchema.safeParse(JSON.parse(buffer.slice(0, newline)));
            buffer = buffer.slice(newline + 1);
            if (!parsed.success) continue;
            const event = parsed.data;
            if (event.type === 'start') start = event;
            else if (event.type === 'delta') {
              text += event.text;
              handlers.onDelta(text);
            } else if (event.type === 'error') {
              throw new CvAiError(event.code, event.message, res.status);
            } else if (event.type === 'done' && start) {
              return { ...start, text };
            }
          }
        }
      } catch (error) {
        if (error instanceof CvAiError) throw error;
        if (handlers.signal?.aborted) throw new CvAiError('CANCELLED', 'Đã dừng.', 0);
        throw new CvAiError('AI_INTERRUPTED', ERROR_MESSAGES_VI.AI_INTERRUPTED, res.status);
      }
      // Stream đóng mà không có sự kiện "done": coi như bị gián đoạn
      throw new CvAiError('AI_INTERRUPTED', ERROR_MESSAGES_VI.AI_INTERRUPTED, res.status);
    },

    /**
     * Bóc tách CV có sẵn (POST multipart /cv-ai/parse). Dùng XMLHttpRequest để có tiến độ tải lên
     * (fetch chưa báo được). `consent` phải là true (người dùng đã tick đồng ý). Kết quả KHÔNG tự
     * ghi vào CV: hiện màn xem lại rồi mới áp dụng bằng `applyParsedCv`.
     */
    parse(
      file: Blob & { name?: string },
      handlers: { consent: boolean; onProgress?: (p: ParseProgress) => void; signal?: AbortSignal },
    ): Promise<ParseResponse> {
      return new Promise((resolve, reject) => {
        if (handlers.signal?.aborted) {
          reject(new CvAiError('CANCELLED', 'Đã dừng.', 0));
          return;
        }
        const form = new FormData();
        form.set(PARSE_FORM_FIELDS.consent, handlers.consent ? 'true' : 'false');
        form.set(PARSE_FORM_FIELDS.file, file, file.name ?? 'cv');

        const xhr = new XMLHttpRequest();
        const onAbort = () => xhr.abort();
        handlers.signal?.addEventListener('abort', onAbort, { once: true });
        const done = () => handlers.signal?.removeEventListener('abort', onAbort);

        xhr.open('POST', `${baseUrl}/cv-ai/parse`);
        xhr.responseType = 'text';
        xhr.upload.onprogress = (event) => {
          handlers.onProgress?.({
            phase: 'upload',
            percent: event.lengthComputable ? Math.round((event.loaded / event.total) * 100) : null,
          });
        };
        xhr.upload.onload = () => handlers.onProgress?.({ phase: 'processing', percent: 100 });
        xhr.onabort = () => {
          done();
          reject(new CvAiError('CANCELLED', 'Đã dừng.', 0));
        };
        xhr.onerror = () => {
          done();
          reject(new CvAiError('NETWORK_ERROR', NETWORK_MESSAGE, 0));
        };
        xhr.onload = () => {
          done();
          const headers = new Headers();
          for (const name of [HEADERS.quotaRemaining, HEADERS.quotaLimit]) {
            const value = xhr.getResponseHeader(name);
            if (value !== null) headers.set(name, value);
          }
          readQuota(headers);
          let body: unknown = null;
          try {
            body = JSON.parse(xhr.responseText);
          } catch {
            // để null: báo lỗi chung bên dưới
          }
          if (xhr.status < 200 || xhr.status >= 300) {
            const parsed = ErrorResponseSchema.safeParse(body);
            if (parsed.success) {
              const { code, message, details } = parsed.data.error;
              reject(new CvAiError(code, message, xhr.status, details));
            } else {
              reject(new CvAiError('INTERNAL_ERROR', ERROR_MESSAGES_VI.INTERNAL_ERROR, xhr.status));
            }
            return;
          }
          const parsed = ParseResponseSchema.safeParse(body);
          if (!parsed.success) {
            reject(
              new CvAiError('AI_OUTPUT_INVALID', ERROR_MESSAGES_VI.AI_OUTPUT_INVALID, xhr.status),
            );
            return;
          }
          resolve(parsed.data);
        };
        xhr.send(form);
      });
    },

    /** Ghi nhận Dùng / Bỏ. Không chặn giao diện; lỗi bị bỏ qua. */
    feedback(input: { requestId: string; accepted: boolean; item?: string }): void {
      void fetch(`${baseUrl}/cv-ai/feedback`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
        keepalive: true,
      }).catch(() => undefined);
    },
  };
}

export type CvAiClient = ReturnType<typeof createCvAiClient>;

/** Câu tiếng Việt cho mọi loại lỗi (dùng message của server nếu có). */
export function aiErrorMessage(error: unknown): string {
  if (error instanceof CvAiError) return error.message;
  return ERROR_MESSAGES_VI.INTERNAL_ERROR;
}
