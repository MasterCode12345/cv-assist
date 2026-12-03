import { describe, expect, it, vi } from 'vitest';
import {
  RetryFailure,
  abortableSleep,
  classifyProviderError,
  parseRetryAfterMs,
  withRetry,
} from '../../src/ai/retry.js';
import { lowestThinkingOptions } from '../../src/ai/thinking.js';
import { providerError, TEST_RETRY_POLICY } from '../helpers/mock-ai.js';

describe('classifyProviderError', () => {
  it.each([
    [429, true, true],
    [503, true, true],
    [529, true, true],
    [500, false, true],
    [502, false, true],
    [400, false, false],
    [401, false, false],
  ])('HTTP %s → busy=%s, retryable=%s', (status, busy, retryable) => {
    const info = classifyProviderError(providerError(status));
    expect(info).toMatchObject({ status, busy, retryable });
  });

  it('lỗi không phải từ provider thì không retry', () => {
    expect(classifyProviderError(new Error('x'))).toEqual({ busy: false, retryable: false });
  });

  it('đọc retryDelay trong body lỗi của Gemini', () => {
    expect(classifyProviderError(providerError(429, { retryDelaySeconds: 17 })).retryAfterMs).toBe(
      17_000,
    );
  });
});

describe('parseRetryAfterMs', () => {
  it('đọc header retry-after (giây), retry-after-ms và ngày giờ', () => {
    expect(parseRetryAfterMs({ 'Retry-After': '3' }, undefined)).toBe(3000);
    expect(parseRetryAfterMs({ 'retry-after-ms': '250' }, undefined)).toBe(250);
    const now = Date.parse('2026-11-29T10:00:00Z');
    expect(
      parseRetryAfterMs({ 'retry-after': 'Sun, 29 Nov 2026 10:00:05 GMT' }, undefined, now),
    ).toBe(5000);
    expect(parseRetryAfterMs({}, '{"retryDelay": "1.5s"}')).toBe(1500);
    expect(parseRetryAfterMs(undefined, 'không có gì')).toBeUndefined();
  });
});

describe('withRetry', () => {
  const noSleep = vi.fn(async () => undefined);

  it('thành công ngay thì chỉ gọi một lần', async () => {
    const fn = vi.fn(async () => 'ok');
    expect(await withRetry(fn, TEST_RETRY_POLICY, { sleep: noSleep })).toEqual({
      value: 'ok',
      attempts: 1,
    });
  });

  it('429 hai lần rồi thành công → 3 lần gọi, có backoff', async () => {
    const sleep = vi.fn(async (_ms: number) => undefined);
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(providerError(429))
      .mockRejectedValueOnce(providerError(503))
      .mockResolvedValueOnce('ok');
    const onRetry = vi.fn();
    const result = await withRetry(
      fn,
      { maxRetries: 2, baseDelayMs: 100, maxDelayMs: 8000 },
      { sleep, random: () => 0, onRetry },
    );
    expect(result).toEqual({ value: 'ok', attempts: 3 });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
    expect(onRetry).toHaveBeenNthCalledWith(1, { attempt: 1, delayMs: 100, status: 429 });
  });

  it('vẫn 429 sau 2 lần thử lại → RetryFailure với attempts = 3', async () => {
    const fn = vi.fn(async () => {
      throw providerError(429);
    });
    const error = await withRetry(fn, TEST_RETRY_POLICY, { sleep: noSleep }).catch((e) => e);
    expect(error).toBeInstanceOf(RetryFailure);
    expect(error.attempts).toBe(3);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('lỗi 400 không thử lại', async () => {
    const fn = vi.fn(async () => {
      throw providerError(400);
    });
    const error = await withRetry(fn, TEST_RETRY_POLICY, { sleep: noSleep }).catch((e) => e);
    expect(error.attempts).toBe(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('provider bảo chờ quá lâu (quá maxDelayMs) thì dừng ngay', async () => {
    const fn = vi.fn(async () => {
      throw providerError(429, { retryDelaySeconds: 40 });
    });
    const error = await withRetry(fn, TEST_RETRY_POLICY, { sleep: noSleep }).catch((e) => e);
    expect(error.attempts).toBe(1);
  });

  it('dùng thời gian chờ provider đề xuất nếu dài hơn backoff', async () => {
    const sleep = vi.fn(async () => undefined);
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(providerError(429, { retryDelaySeconds: 2 }))
      .mockResolvedValueOnce('ok');
    await withRetry(
      fn,
      { maxRetries: 2, baseDelayMs: 100, maxDelayMs: 8000 },
      { sleep, random: () => 0 },
    );
    expect(sleep).toHaveBeenCalledWith(2000, undefined);
  });

  it('abortableSleep dừng khi signal bị hủy', async () => {
    const controller = new AbortController();
    const pending = abortableSleep(10_000, controller.signal);
    controller.abort(new Error('hết giờ'));
    await expect(pending).rejects.toThrow('hết giờ');
  });
});

describe('lowestThinkingOptions', () => {
  it.each([
    ['gemini-3.8-flash', { thinkingLevel: 'low' }],
    ['gemini-3.5-flash-lite', { thinkingLevel: 'minimal' }],
    ['gemini-3.6-flash', { thinkingLevel: 'minimal' }],
    ['gemini-2.5-flash', { thinkingBudget: 0 }],
    ['gemini-2.5-pro', { thinkingBudget: 128 }],
    ['gemini-9-ultra-moi', { thinkingLevel: 'low' }],
  ])('%s → %j', (modelId, thinkingConfig) => {
    expect(lowestThinkingOptions('google', modelId)).toEqual({ google: { thinkingConfig } });
  });

  it('Gemini 2.0 không có chế độ suy nghĩ; Anthropic/OpenAI không đặt gì', () => {
    expect(lowestThinkingOptions('google', 'gemini-2.0-flash')).toBeUndefined();
    expect(lowestThinkingOptions('anthropic', 'claude-haiku-5-5')).toBeUndefined();
    expect(lowestThinkingOptions('openai', 'gpt-5.5')).toBeUndefined();
  });
});
