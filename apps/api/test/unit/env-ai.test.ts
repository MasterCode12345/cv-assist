import { describe, expect, it } from 'vitest';
import { parseEnv, providerApiKey } from '../../src/config/env.js';

const BASE = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  CV_AI_SERVICE_API_KEY: 'k'.repeat(32),
};
const FAKE_GEMINI_KEY = 'fake-gemini-key-for-tests-only';

describe('parseEnv: cấu hình AI', () => {
  it('AI tắt thì không cần model hay key', () => {
    const env = parseEnv({ ...BASE, CV_AI_ENABLED: 'false' });
    expect(env.CV_AI_ENABLED).toBe(false);
    expect(env.CV_AI_PROVIDER).toBe('google');
    expect(env.CV_AI_DAILY_LIMIT_PER_USER).toBe(30);
    expect(env.CV_AI_CACHE_TTL_DAYS).toBe(30);
  });

  it('AI bật: cần CV_AI_MODEL, CV_AI_MODEL_FAST và key của đúng provider', () => {
    expect(() => parseEnv({ ...BASE, CV_AI_ENABLED: 'true' })).toThrow(
      /CV_AI_MODEL: Bắt buộc[\s\S]*CV_AI_MODEL_FAST: Bắt buộc[\s\S]*GOOGLE_GENERATIVE_AI_API_KEY: Bắt buộc/,
    );
    const env = parseEnv({
      ...BASE,
      CV_AI_ENABLED: 'true',
      CV_AI_MODEL: 'gemini-3.8-flash',
      CV_AI_MODEL_FAST: 'gemini-3.5-flash-lite',
      GOOGLE_GENERATIVE_AI_API_KEY: FAKE_GEMINI_KEY,
    });
    expect(providerApiKey(env)).toBe(FAKE_GEMINI_KEY);
  });

  it('key rỗng trong .env (KEY=) bị coi là thiếu', () => {
    expect(() =>
      parseEnv({
        ...BASE,
        CV_AI_ENABLED: 'true',
        CV_AI_MODEL: 'm',
        CV_AI_MODEL_FAST: 'm',
        GOOGLE_GENERATIVE_AI_API_KEY: '',
      }),
    ).toThrow(/GOOGLE_GENERATIVE_AI_API_KEY/);
  });

  it('đổi provider thì đòi key của provider đó', () => {
    expect(() =>
      parseEnv({
        ...BASE,
        CV_AI_ENABLED: 'true',
        CV_AI_PROVIDER: 'anthropic',
        CV_AI_MODEL: 'claude-sonnet-5-5',
        CV_AI_MODEL_FAST: 'claude-haiku-5-5',
        GOOGLE_GENERATIVE_AI_API_KEY: FAKE_GEMINI_KEY,
      }),
    ).toThrow(/ANTHROPIC_API_KEY/);
  });

  it('thông báo lỗi không bao giờ chứa giá trị key', () => {
    try {
      parseEnv({
        ...BASE,
        CV_AI_ENABLED: 'true',
        CV_AI_PROVIDER: 'openai',
        GOOGLE_GENERATIVE_AI_API_KEY: FAKE_GEMINI_KEY,
      });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain(FAKE_GEMINI_KEY);
      expect(String(error)).not.toContain(BASE.CV_AI_SERVICE_API_KEY);
    }
  });

  it('bắt lỗi gõ tên model (ví dụ dán thừa "CV_AI_MODEL=")', () => {
    expect(() =>
      parseEnv({
        ...BASE,
        CV_AI_ENABLED: 'true',
        CV_AI_MODEL: 'CV_AI_MODEL=gemini-3.5-flash-lite',
        CV_AI_MODEL_FAST: 'gemini-3.5-flash-lite',
        GOOGLE_GENERATIVE_AI_API_KEY: FAKE_GEMINI_KEY,
      }),
    ).toThrow(/CV_AI_MODEL: Tên model chỉ gồm chữ, số/);
    expect(
      parseEnv({ ...BASE, CV_AI_MODEL: 'models/gemini-3.5-flash-lite:latest' }).CV_AI_MODEL,
    ).toBe('models/gemini-3.5-flash-lite:latest');
  });

  it.each([
    ['hạn mức âm', { CV_AI_DAILY_LIMIT_PER_USER: '-1' }],
    ['TTL cache 0 ngày', { CV_AI_CACHE_TTL_DAYS: '0' }],
    ['provider lạ', { CV_AI_PROVIDER: 'mistral' }],
  ])('từ chối: %s', (_label, extra) => {
    expect(() => parseEnv({ ...BASE, ...extra })).toThrow(/Cấu hình môi trường không hợp lệ/);
  });
});
