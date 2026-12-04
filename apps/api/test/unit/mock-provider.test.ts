import {
  AiDraftResponseSchema,
  IMPROVE_ACTIONS,
  ImproveTextResponseSchema,
  MatchResponseSchema,
  ParseResponseSchema,
  ReviewResponseSchema,
  RewriteBulletsResponseSchema,
  SkillsResponseSchema,
  SummaryStreamEventSchema,
  TranslateCvResponseSchema,
  toCompactCv,
} from '@cv-assist/cv-schema';
import { readFileSync } from 'node:fs';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createAiGateway } from '../../src/ai/gateway.js';
import { createModelRegistry } from '../../src/ai/providers.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/lib/logger.js';
import { TEST_ENV, postJson, withServer } from '../helpers/app.js';
import { fixture, postParse } from '../helpers/files.js';
import { createMemoryStores } from '../helpers/memory-stores.js';

/*
 * Provider giả lập (CV_AI_PROVIDER=mock) dùng để chạy thử giao diện không tốn lượt gọi.
 * Test này giữ cho mọi endpoint vẫn chạy được với nó khi prompt thay đổi.
 */
const env = parseEnv({
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  CV_AI_SERVICE_API_KEY: 'k'.repeat(32),
  CV_AI_ENABLED: 'true',
  CV_AI_PROVIDER: 'mock',
  NODE_ENV: 'test',
});
const logger = createLogger({ silent: true });
const app = createApp({
  env: TEST_ENV,
  logger,
  checkDb: async () => true,
  stores: createMemoryStores(),
  ai: createAiGateway(createModelRegistry(env), { logger }),
});
const target = {
  industry: 'Kế toán – Kiểm toán',
  specialization: 'Kế toán thuế',
  yearsOfExperience: 2,
};

describe('provider giả lập (mock)', () => {
  it('không cần key; bị chặn khi NODE_ENV=production', () => {
    expect(env.CV_AI_PROVIDER).toBe('mock');
    expect(() =>
      parseEnv({
        ...env,
        CV_AI_ENABLED: 'true',
        CV_AI_FREE_TIER: 'false',
        NODE_ENV: 'production',
      } as unknown as NodeJS.ProcessEnv),
    ).toThrow(/mock/);
  });

  it('mọi endpoint AI chạy được và trả đúng schema', async () => {
    await withServer(app, async (baseUrl) => {
      const draft = AiDraftResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/draft', {
            ...target,
            template: 'modern',
            language: 'vi',
          })
        ).json(),
      );
      expect(draft.model).toBe('mock-main');
      expect(draft.summaries.length).toBeGreaterThan(0);
      expect(draft.summaries.join(' ')).not.toContain('Cử nhân'); // lớp chặn bằng cấp
      expect(draft.skills.soft).toContain('Giải quyết vấn đề'); // bỏ tiền tố "Kỹ năng"
      expect(draft.certifications.map((c) => c.name)).toContain('IELTS');

      const skills = SkillsResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/skills', {
            ...target,
            language: 'vi',
            existingSkills: ['Excel'],
          })
        ).json(),
      );
      // lọc trùng chuyên môn và gần trùng kỹ năng đã có
      expect(skills.professional).not.toContain('Kế toán thuế');
      expect(skills.tools).not.toContain('Excel nâng cao');

      for (const action of IMPROVE_ACTIONS) {
        const res = await postJson(baseUrl, '/api/cv-ai/improve-text', {
          text: 'Tôi làm kế toán. Tôi lập báo cáo.',
          action,
          language: 'vi',
        });
        expect(ImproveTextResponseSchema.parse(await res.json()).text.length).toBeGreaterThan(0);
      }

      const bullets = RewriteBulletsResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/rewrite-bullets', {
            section: 'experience',
            text: 'Lập báo cáo thuế hằng tháng. Đối chiếu công nợ.',
            language: 'vi',
          })
        ).json(),
      );
      // mock cố ý bịa "30%": lớp chặn phải thay bằng placeholder
      expect(bullets.bullets.join(' ')).not.toContain('30');
      expect(bullets.hasPlaceholders).toBe(true);

      const res = await postJson(baseUrl, '/api/cv-ai/summary', {
        cv: toCompactCv(SAMPLE_CV_EN),
        language: 'en',
      });
      const events = (await res.text())
        .split('\n')
        .filter(Boolean)
        .map((line) => SummaryStreamEventSchema.parse(JSON.parse(line)));
      expect(events[0]).toMatchObject({ type: 'start', model: 'mock-main' });
      expect(events.at(-1)).toMatchObject({ type: 'done' });
      expect(events.filter((e) => e.type === 'delta').length).toBeGreaterThan(5);

      // /review: mock cố ý bịa "25%", trỏ vào email và vào kinh nghiệm không có
      const review = ReviewResponseSchema.parse(
        await (await postJson(baseUrl, '/api/cv-ai/review', { cv: SAMPLE_CV_VI })).json(),
      );
      expect(review.suggestions.map((s) => s.field)).toEqual([
        'work.0.highlights.0',
        'basics.summary',
        'skills',
      ]);
      expect(review.suggestions[0]!.example).toContain('[X%]');
      expect(JSON.stringify(review.suggestions)).not.toContain('25%');

      // /parse: mock cố ý trả đủ ba lỗi a, b, c; lớp xử lý bằng code phải sửa hết
      const parsed = ParseResponseSchema.parse(
        await (
          await postParse(baseUrl, {
            bytes: fixture('vi-2cot-marketing.pdf'),
            name: 'vi-2cot-marketing.pdf',
          })
        ).json(),
      );
      expect(parsed.model).toBe('mock-main');
      expect(parsed.cv.basics.name).toBe('Lê Thị Mai');
      expect(parsed.cv.basics.location.address).toBe('');
      expect(parsed.uncertainFields.map((u) => u.field)).toContain('basics.location.address');
      expect(JSON.stringify(parsed.cv)).not.toMatch(/[\uE000-\uF8FF\u25AF]/u);
      expect(parsed.cv.basics.summary).not.toContain('\n');

      // /match: mock cố ý xếp dòng giới tính/tuổi vào kỹ năng, thêm kỹ năng không có trong tin, viết
      // sai số năm ("7 năm"), viết số không có trong CV ("40 dự án") và nối "A và B và C"
      const job = readFileSync(
        new URL('../../../../fixtures/jd-samples/vi-frontend-chen-lenh.txt', import.meta.url),
        'utf8',
      );
      const match = MatchResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/match', { cv: SAMPLE_CV_VI, job: { text: job } })
        ).json(),
      );
      expect(match.requirements.excluded.map((e) => e.category)).toEqual([
        'gender',
        'age',
        'marital',
      ]);
      expect(match.match.keywords.map((k) => k.name)).not.toContain('Blockchain');
      expect(match.match.keywords.find((k) => k.name === 'GraphQL')).toMatchObject({
        matched: false,
      });
      expect(match.suggestions[0]).toMatchObject({ id: 'summary' });
      const summary = match.suggestions[0]!.after;
      expect(summary).toContain('3 năm làm việc'); // số năm của CV mẫu, không phải [X] hay 7
      expect(summary).toContain('[X] dự án');
      expect(summary).not.toMatch(/ và [^,.]* và /u);

      // /translate-cv: mock thêm "(EN) " và cố ý đổi số ở ô đầu tiên có số
      const translated = TranslateCvResponseSchema.parse(
        await (
          await postJson(baseUrl, '/api/cv-ai/translate-cv', { cv: SAMPLE_CV_VI, to: 'en' })
        ).json(),
      );
      expect(translated.items.find((i) => i.field === 'basics.summary')).toMatchObject({
        status: 'kept',
      });
      expect(translated.items.find((i) => i.field === 'skills.0.name')).toMatchObject({
        status: 'unchanged',
      });
      expect(translated.items.filter((i) => i.status === 'translated').length).toBeGreaterThan(10);
    });
  });
});
