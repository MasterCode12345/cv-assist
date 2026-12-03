import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/lib/errors.js';
import { stableStringify } from '../../src/lib/hash.js';
import { nextVnMidnight, vnDate } from '../../src/lib/time.js';
import { normalizeKeyText, skillsCacheKey } from '../../src/services/cache-key.js';
import { createQuotaService } from '../../src/services/quota.js';
import { createMemoryStores } from '../helpers/memory-stores.js';

const CONTEXT = { promptVersion: 'v1', provider: 'google', model: 'gemini-3.5-flash-lite' };
const INPUT = {
  industry: 'Kế toán – Kiểm toán',
  specialization: 'Kế toán tổng hợp',
  yearsOfExperience: 3,
  language: 'vi' as const,
};

describe('khóa cache /skills', () => {
  it('cùng tham số → cùng khóa; khóa là sha256 hex', () => {
    const a = skillsCacheKey(INPUT, CONTEXT);
    expect(a.key).toMatch(/^[0-9a-f]{64}$/);
    expect(skillsCacheKey({ ...INPUT }, { ...CONTEXT }).key).toBe(a.key);
  });

  it('không phân biệt hoa thường, khoảng trắng thừa, dạng Unicode (NFC/NFD)', () => {
    const base = skillsCacheKey(INPUT, CONTEXT).key;
    const variant = skillsCacheKey(
      {
        ...INPUT,
        industry: '  KẾ TOÁN  –   kiểm toán ',
        specialization: 'Kế toán tổng hợp'.normalize('NFD'),
      },
      CONTEXT,
    ).key;
    expect(variant).toBe(base);
  });

  it('số năm trong cùng nhóm → cùng khóa; khác nhóm → khác khóa', () => {
    const three = skillsCacheKey({ ...INPUT, yearsOfExperience: 3 }, CONTEXT).key;
    expect(skillsCacheKey({ ...INPUT, yearsOfExperience: 5.5 }, CONTEXT).key).toBe(three);
    expect(skillsCacheKey({ ...INPUT, yearsOfExperience: 6 }, CONTEXT).key).not.toBe(three);
  });

  it.each([
    ['ngôn ngữ', { input: { language: 'en' as const } }],
    ['chuyên môn', { input: { specialization: 'Kế toán thuế' } }],
    ['PROMPT_VERSION', { context: { promptVersion: 'v2' } }],
    ['model', { context: { model: 'gemini-3.8-flash' } }],
  ])('đổi %s → khác khóa', (_label, change) => {
    const base = skillsCacheKey(INPUT, CONTEXT).key;
    const changed = skillsCacheKey(
      { ...INPUT, ...('input' in change ? change.input : {}) },
      { ...CONTEXT, ...('context' in change ? change.context : {}) },
    ).key;
    expect(changed).not.toBe(base);
  });

  it('params lưu kèm không có thông tin cá nhân, chỉ có nhóm năm', () => {
    expect(skillsCacheKey(INPUT, CONTEXT).params).toEqual({
      feature: 'skills',
      industry: 'kế toán – kiểm toán',
      specialization: 'kế toán tổng hợp',
      years: '3-5',
      language: 'vi',
      ...CONTEXT,
    });
  });

  it('stableStringify không phụ thuộc thứ tự khóa', () => {
    expect(stableStringify({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(
      stableStringify({ a: [2, { c: 4, d: 3 }], b: 1 }),
    );
    expect(normalizeKeyText('  A   B ')).toBe('a b');
  });
});

describe('giờ Việt Nam', () => {
  it('ngày đổi lúc 00:00 giờ Việt Nam (17:00 UTC)', () => {
    expect(vnDate(new Date('2026-11-29T16:59:59Z'))).toBe('2026-11-29');
    expect(vnDate(new Date('2026-11-29T17:00:00Z'))).toBe('2026-11-30');
  });

  it('mốc làm mới hạn mức là 00:00 ngày hôm sau theo giờ Việt Nam', () => {
    expect(nextVnMidnight(new Date('2026-11-29T03:00:00Z')).toISOString()).toBe(
      '2026-11-29T17:00:00.000Z',
    );
    expect(nextVnMidnight(new Date('2026-12-31T18:00:00Z')).toISOString()).toBe(
      '2027-01-01T17:00:00.000Z',
    );
  });
});

describe('hạn mức theo ngày', () => {
  it('giữ đúng `limit` lượt rồi báo RATE_LIMITED tiếng Việt kèm thời điểm làm mới', async () => {
    const stores = createMemoryStores();
    const quota = createQuotaService(stores.quota, {
      limit: 2,
      now: () => new Date('2026-11-29T03:00:00Z'),
    });
    expect((await quota.reserve('u1')).remaining).toBe(1);
    expect((await quota.reserve('u1')).remaining).toBe(0);
    const error = await quota.reserve('u1').catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('RATE_LIMITED');
    expect(error.status).toBe(429);
    expect(error.message).toBe(
      'Bạn đã dùng hết 2 lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00.',
    );
    expect(error.details).toEqual({ limit: 2, remaining: 0, resetAt: '2026-11-29T17:00:00.000Z' });
    // người dùng khác không bị ảnh hưởng
    expect((await quota.reserve('u2')).remaining).toBe(1);
  });

  it('hoàn lượt khi lỗi; qua ngày mới thì có lượt lại', async () => {
    const stores = createMemoryStores();
    let now = new Date('2026-11-29T16:00:00Z');
    const quota = createQuotaService(stores.quota, { limit: 1, now: () => now });
    const reservation = await quota.reserve('u1');
    await quota.release(reservation);
    expect(await quota.remaining('u1')).toBe(1);
    await quota.reserve('u1');
    await expect(quota.reserve('u1')).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    now = new Date('2026-11-29T17:00:01Z'); // 00:00:01 ngày 30/11 giờ Việt Nam
    expect((await quota.reserve('u1')).day).toBe('2026-11-30');
  });

  it('limit = 0 chặn mọi request', async () => {
    const quota = createQuotaService(createMemoryStores().quota, { limit: 0 });
    await expect(quota.reserve('u1')).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });
});
