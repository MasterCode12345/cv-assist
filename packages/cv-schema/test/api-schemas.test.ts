import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  ERROR_MESSAGES_VI,
  FeedbackRequestSchema,
  IMPROVE_ACTIONS,
  IMPROVE_ACTION_LABELS,
  ImproveTextRequestSchema,
  LIMITS,
  SkillsRequestSchema,
  SkillsResponseSchema,
  DraftInputSchema,
  AiDraftRequestSchema,
  CvCompactSchema,
  CvSchema,
  RewriteBulletsRequestSchema,
  SummaryRequestSchema,
  SummaryStreamEventSchema,
  rateLimitMessageVi,
  toCompactCv,
  yearsBucket,
} from '../src/index.js';
import { SAMPLE_CV_VI } from '../src/samples.js';

describe('yearsBucket', () => {
  it.each([
    [0, 'none'],
    [0.5, 'lt1'],
    [1, '1-2'],
    [2.5, '1-2'],
    [3, '3-5'],
    [5.5, '3-5'],
    [6, '6-10'],
    [10, '6-10'],
    [11, '10+'],
    [50, '10+'],
  ] as const)('%s năm → %s', (years, bucket) => {
    expect(yearsBucket(years)).toBe(bucket);
  });
});

describe('SkillsRequestSchema', () => {
  const valid = {
    industry: 'Kế toán – Kiểm toán',
    specialization: 'Kế toán tổng hợp',
    yearsOfExperience: 3,
    language: 'vi',
  };

  it('nhận input hợp lệ, trim chuỗi, mặc định existingSkills = []', () => {
    const parsed = SkillsRequestSchema.parse({ ...valid, industry: '  Kế toán  ' });
    expect(parsed.industry).toBe('Kế toán');
    expect(parsed.existingSkills).toEqual([]);
  });

  it.each([
    ['thiếu ngành', { ...valid, industry: '   ' }],
    ['ngành quá dài', { ...valid, industry: 'a'.repeat(LIMITS.shortText + 1) }],
    ['số năm âm', { ...valid, yearsOfExperience: -1 }],
    ['số năm dạng chuỗi', { ...valid, yearsOfExperience: '3' }],
    ['ngôn ngữ lạ', { ...valid, language: 'fr' }],
    [
      'quá nhiều kỹ năng đã có',
      { ...valid, existingSkills: Array.from({ length: LIMITS.items.skills + 1 }, () => 'x') },
    ],
  ])('từ chối: %s', (_label, input) => {
    expect(SkillsRequestSchema.safeParse(input).success).toBe(false);
  });

  it('response cần requestId dạng UUID', () => {
    const base = {
      professional: [],
      tools: [],
      soft: [],
      cached: false,
      model: 'gemini-3.5-flash-lite',
      fallbackFrom: null,
    };
    expect(SkillsResponseSchema.safeParse({ ...base, requestId: 'abc' }).success).toBe(false);
    expect(
      SkillsResponseSchema.safeParse({ ...base, requestId: globalThis.crypto.randomUUID() })
        .success,
    ).toBe(true);
  });
});

describe('ImproveTextRequestSchema', () => {
  it('nhận đủ 4 action và có nhãn tiếng Việt cho từng action', () => {
    for (const action of IMPROVE_ACTIONS) {
      expect(
        ImproveTextRequestSchema.safeParse({ text: 'Xin chào', action, language: 'vi' }).success,
      ).toBe(true);
      expect(IMPROVE_ACTION_LABELS[action]).toBeTruthy();
    }
  });

  it.each([
    ['text rỗng', { text: '   ', action: 'fix', language: 'vi' }],
    ['text quá dài', { text: 'a'.repeat(LIMITS.description + 1), action: 'fix', language: 'vi' }],
    ['action lạ', { text: 'abc', action: 'summarize', language: 'vi' }],
  ])('từ chối: %s', (_label, input) => {
    expect(ImproveTextRequestSchema.safeParse(input).success).toBe(false);
  });
});

describe('FeedbackRequestSchema', () => {
  it('nhận item dạng đường dẫn, từ chối ký tự lạ', () => {
    const requestId = globalThis.crypto.randomUUID();
    expect(
      FeedbackRequestSchema.safeParse({ requestId, accepted: true, item: 'summaries.1' }).success,
    ).toBe(true);
    expect(
      FeedbackRequestSchema.safeParse({ requestId, accepted: true, item: 'a b' }).success,
    ).toBe(false);
  });
});

describe('DraftInputSchema', () => {
  it('nhận CV mẫu và mặc định title rỗng', () => {
    const parsed = DraftInputSchema.parse({ cv: SAMPLE_CV_VI });
    expect(parsed.title).toBe('');
    expect(parsed.cv.basics.name).toBe(SAMPLE_CV_VI.basics.name);
  });
});

describe('mã lỗi', () => {
  it('mọi mã lỗi đều có HTTP status và thông báo tiếng Việt', () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
      expect(ERROR_MESSAGES_VI[code]).toMatch(/[ạ-ỹà-ýđ]/i);
    }
    expect(ERROR_HTTP_STATUS.AI_BUSY).toBe(503);
    expect(rateLimitMessageVi(30)).toBe(
      'Bạn đã dùng hết 30 lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00.',
    );
  });
});

describe('toCompactCv (CV rút gọn gửi cho AI)', () => {
  it('bỏ mọi thông tin cá nhân, giữ dữ kiện nghề nghiệp', () => {
    const compact = toCompactCv(SAMPLE_CV_VI);
    const text = JSON.stringify(compact);
    for (const pii of [
      SAMPLE_CV_VI.basics.name,
      SAMPLE_CV_VI.basics.email,
      SAMPLE_CV_VI.basics.phone,
      SAMPLE_CV_VI.basics.dateOfBirth,
      SAMPLE_CV_VI.basics.location.address,
    ]) {
      expect(text).not.toContain(pii);
    }
    expect(compact).not.toHaveProperty('basics');
    expect(compact.label).toBe('Lập trình viên Frontend');
    expect(compact.work[0]).toMatchObject({ position: 'Lập trình viên Frontend', isCurrent: true });
    expect(compact.languages[0]).toEqual({
      language: 'Tiếng Anh',
      fluency: 'intermediate',
      certificate: 'TOEIC 750',
    });
    expect(CvCompactSchema.safeParse(compact).success).toBe(true);
  });

  it('cắt bớt mảng và đoạn văn dài', () => {
    const big = CvSchema.parse({
      basics: { summary: 'a'.repeat(1500) },
      work: Array.from({ length: 15 }, (_, i) => ({
        id: `w${i}`,
        highlights: Array.from({ length: 10 }, () => 'x'),
      })),
    });
    const compact = toCompactCv(big);
    expect(compact.summary).toHaveLength(600);
    expect(compact.work).toHaveLength(6);
    expect(compact.work[0]?.highlights).toHaveLength(5);
  });
});

describe('schema /draft, /summary, /rewrite-bullets', () => {
  it('AiDraftRequest cần template hợp lệ', () => {
    const base = {
      industry: 'Kế toán',
      specialization: 'Kế toán thuế',
      yearsOfExperience: 1,
      language: 'vi',
    };
    expect(AiDraftRequestSchema.safeParse({ ...base, template: 'ats' }).success).toBe(true);
    expect(AiDraftRequestSchema.safeParse({ ...base, template: 'fancy' }).success).toBe(false);
  });

  it('SummaryRequest mặc định giọng chuyên nghiệp; sự kiện stream đúng dạng', () => {
    const parsed = SummaryRequestSchema.parse({ cv: { language: 'vi' }, language: 'vi' });
    expect(parsed.tone).toBe('professional');
    expect(SummaryStreamEventSchema.parse({ type: 'delta', text: 'Kế toán' })).toEqual({
      type: 'delta',
      text: 'Kế toán',
    });
    expect(
      SummaryStreamEventSchema.safeParse({ type: 'error', code: 'AI_INTERRUPTED', message: 'x' })
        .success,
    ).toBe(true);
  });

  it('RewriteBulletsRequest cần text không rỗng, section hợp lệ', () => {
    const base = { section: 'experience', text: 'Làm kế toán', language: 'vi' };
    expect(RewriteBulletsRequestSchema.parse(base)).toMatchObject({ title: '', organization: '' });
    expect(RewriteBulletsRequestSchema.safeParse({ ...base, text: ' ' }).success).toBe(false);
    expect(RewriteBulletsRequestSchema.safeParse({ ...base, section: 'education' }).success).toBe(
      false,
    );
  });
});
