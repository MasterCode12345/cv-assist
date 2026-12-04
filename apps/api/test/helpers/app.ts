import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Express } from 'express';
import { createApp, type AppDeps } from '../../src/app.js';
import { createLogger, type Logger } from '../../src/lib/logger.js';
import type { Stores } from '../../src/services/stores.js';
import { createMemoryStores } from './memory-stores.js';
import { createMockModels, createTestGateway, type DoGenerate, type DoStream } from './mock-ai.js';
import type { ModelTier } from '../../src/ai/providers.js';

export const TEST_API_KEY = 'test-service-key-0123456789abcdef';
export const TEST_USER_ID = 'user-test-1';

/** Logger ghi vào mảng để test có thể kiểm tra nội dung log. */
export function createMemoryLogger(): { logger: Logger; lines: string[] } {
  const lines: string[] = [];
  return { logger: createLogger({ write: (line) => lines.push(line) }), lines };
}

export const TEST_ENV: AppDeps['env'] = {
  NODE_ENV: 'test',
  CV_AI_SERVICE_API_KEY: TEST_API_KEY,
  CV_AI_DAILY_LIMIT_PER_USER: 30,
  CV_AI_CACHE_TTL_DAYS: 30,
};

/** App với store trong bộ nhớ, AI tắt (dùng cho test không liên quan tới model). */
export function createTestApp(overrides: Partial<AppDeps> = {}): Express {
  return createApp({
    env: TEST_ENV,
    logger: createLogger({ silent: true }),
    checkDb: async () => true,
    stores: createMemoryStores(),
    ai: null,
    ...overrides,
  });
}

export interface AiTestContextOptions<S extends Stores> {
  doGenerate?: Partial<Record<ModelTier, DoGenerate>>;
  doStream?: Partial<Record<ModelTier, DoStream>>;
  limit?: number;
  aiEnabled?: boolean;
  stores?: S;
  now?: () => Date;
  /** Ghi đè vài biến môi trường (ví dụ CV_AI_PROVIDER: 'mock'). */
  env?: Partial<AppDeps['env']>;
}

/** App có AI dùng MockLanguageModelV4 (không gọi mạng), store tùy chọn, logger ghi vào mảng. */
export function createAiTestContext<S extends Stores = ReturnType<typeof createMemoryStores>>(
  options: AiTestContextOptions<S> = {},
) {
  const stores = (options.stores ?? createMemoryStores()) as S;
  const { logger, lines } = createMemoryLogger();
  const models = createMockModels(options.doGenerate, options.doStream);
  const app = createApp({
    env: { ...TEST_ENV, CV_AI_DAILY_LIMIT_PER_USER: options.limit ?? 30, ...options.env },
    logger,
    checkDb: async () => true,
    stores,
    ai: options.aiEnabled === false ? null : createTestGateway(models, logger),
    ...(options.now ? { now: options.now } : {}),
  });
  return { app, stores, models, logLines: lines };
}

/** Chạy app trên cổng ngẫu nhiên, gọi `run` với base URL, rồi đóng server. */
export async function withServer<T>(
  app: Express,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> {
  const server = await new Promise<Server>((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  try {
    const { port } = server.address() as AddressInfo;
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

/** Header xác thực hợp lệ. */
export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { 'x-api-key': TEST_API_KEY, 'x-user-id': TEST_USER_ID, ...extra };
}

/** POST JSON với header xác thực. */
export function postJson(
  baseUrl: string,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: authHeaders({ 'content-type': 'application/json', ...headers }),
    body: JSON.stringify(body),
  });
}
