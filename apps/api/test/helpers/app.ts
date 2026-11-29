import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Express } from 'express';
import { createApp, type AppDeps } from '../../src/app.js';
import { createLogger, type Logger } from '../../src/lib/logger.js';

export const TEST_API_KEY = 'test-service-key-0123456789abcdef';
export const TEST_USER_ID = 'user-test-1';

/** Logger ghi vào mảng để test có thể kiểm tra nội dung log. */
export function createMemoryLogger(): { logger: Logger; lines: string[] } {
  const lines: string[] = [];
  return { logger: createLogger({ write: (line) => lines.push(line) }), lines };
}

export function createTestApp(overrides: Partial<AppDeps> = {}): Express {
  return createApp({
    env: { NODE_ENV: 'test', CV_AI_SERVICE_API_KEY: TEST_API_KEY, CV_AI_ENABLED: true },
    logger: createLogger({ silent: true }),
    checkDb: async () => true,
    ...overrides,
  });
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
