import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';
import { createLogger, sanitizeLogMeta, type LogMeta } from '../../src/lib/logger.js';

const VALID_ENV = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  CV_AI_SERVICE_API_KEY: 'k'.repeat(32),
};

describe('parseEnv', () => {
  it('nhận cấu hình hợp lệ và điền mặc định', () => {
    const env = parseEnv(VALID_ENV);
    expect(env.API_PORT).toBe(4000);
    expect(env.CV_AI_ENABLED).toBe(false);
    expect(env.NODE_ENV).toBe('development');
    expect(parseEnv({ ...VALID_ENV, NODE_ENV: 'production' }).NODE_ENV).toBe('production');
  });

  it('NODE_ENV bắt buộc (không mặc định): thiếu hay rỗng thì báo rõ cách đặt', () => {
    const { NODE_ENV: _omit, ...missing } = VALID_ENV;
    for (const source of [missing, { ...VALID_ENV, NODE_ENV: '' }]) {
      expect(() => parseEnv(source)).toThrow(
        /NODE_ENV: Bắt buộc\. Môi trường thật: NODE_ENV=production\. Khi phát triển: NODE_ENV=development/,
      );
    }
    expect(() => parseEnv({ ...VALID_ENV, NODE_ENV: 'prod' })).toThrow(
      /NODE_ENV: Chỉ nhận development, test hoặc production\./,
    );
  });

  it('đọc CV_AI_ENABLED và API_PORT từ chuỗi', () => {
    const env = parseEnv({
      ...VALID_ENV,
      CV_AI_ENABLED: 'true',
      API_PORT: '4100',
      CV_AI_MODEL: 'gemini-3.8-flash',
      CV_AI_MODEL_FAST: 'gemini-3.5-flash-lite',
      GOOGLE_GENERATIVE_AI_API_KEY: 'fake-key-for-tests',
    });
    expect(env.CV_AI_ENABLED).toBe(true);
    expect(env.API_PORT).toBe(4100);
  });

  it('coi biến rỗng là chưa đặt', () => {
    expect(parseEnv({ ...VALID_ENV, API_PORT: '', CV_AI_ENABLED: '' }).API_PORT).toBe(4000);
  });

  it('báo lỗi rõ ràng và không in giá trị bí mật', () => {
    const secret = 'short-secret';
    expect(() => parseEnv({ ...VALID_ENV, CV_AI_SERVICE_API_KEY: secret })).toThrow(
      /CV_AI_SERVICE_API_KEY: Phải dài ít nhất 24 ký tự/,
    );
    try {
      parseEnv({ ...VALID_ENV, CV_AI_SERVICE_API_KEY: secret });
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });

  it.each([
    ['thiếu DATABASE_URL', { CV_AI_SERVICE_API_KEY: 'k'.repeat(32) }],
    ['DATABASE_URL không phải postgres', { ...VALID_ENV, DATABASE_URL: 'mysql://localhost/db' }],
    ['CV_AI_ENABLED lạ', { ...VALID_ENV, CV_AI_ENABLED: 'yes' }],
    ['cổng sai', { ...VALID_ENV, API_PORT: '70000' }],
  ])('từ chối: %s', (_label, source) => {
    expect(() => parseEnv(source)).toThrow(/Cấu hình môi trường không hợp lệ/);
  });
});

describe('logger', () => {
  it('chỉ giữ trường trong danh sách cho phép', () => {
    const meta = {
      feature: 'skills',
      inputTokens: 120,
      email: 'minhanh.nguyen@example.com',
      cv: { basics: { name: 'Nguyễn Minh Anh' } },
    } as unknown as LogMeta;
    expect(sanitizeLogMeta(meta)).toEqual({ feature: 'skills', inputTokens: 120 });
  });

  it('bỏ giá trị là object dù tên trường hợp lệ, cắt chuỗi quá dài', () => {
    const meta = { status: { nested: true }, model: 'm'.repeat(500) } as unknown as LogMeta;
    const safe = sanitizeLogMeta(meta);
    expect(safe).not.toHaveProperty('status');
    expect(String(safe.model)).toHaveLength(200);
  });

  it('ghi một dòng JSON mỗi lần log', () => {
    const lines: string[] = [];
    const logger = createLogger({ write: (line) => lines.push(line) });
    logger.info('server_started', { port: 4000 });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? '')).toMatchObject({
      level: 'info',
      event: 'server_started',
      port: 4000,
    });
  });
});
