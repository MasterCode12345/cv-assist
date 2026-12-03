import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '../../src/openapi/document.js';
import {
  PROMPT_VERSION,
  currentPromptLock,
  improveTextPrompt,
  skillsPrompt,
} from '../../src/prompts/index.js';
import { userData } from '../../src/prompts/shared/data-block.js';
import { CORE_RULES } from '../../src/prompts/shared/rules.js';
import { authHeaders, createTestApp, withServer } from '../helpers/app.js';

const LOCK_PATH = new URL('../../src/prompts/prompts.lock.json', import.meta.url);
const OPENAPI_PATH = new URL('../../../../docs/cv-assist/openapi.json', import.meta.url);

describe('prompts', () => {
  it('prompts.lock.json khớp nội dung prompt hiện tại', () => {
    const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
    const current = currentPromptLock();
    expect(
      lock,
      'Prompt đã thay đổi: tăng PROMPT_VERSION (src/prompts/version.ts), ghi CHANGELOG.md rồi chạy `npm run prompts:lock`.',
    ).toEqual(current);
    expect(current.promptVersion).toBe(PROMPT_VERSION);
  });

  it('mọi prompt đều có đủ quy tắc chung của mục 6', () => {
    const prompts = [
      skillsPrompt.build({ industry: 'a', specialization: 'b', years: 'none', language: 'vi' }),
      improveTextPrompt.build({ text: 'x', action: 'professional', language: 'en' }),
    ];
    for (const { instructions } of prompts) {
      for (const rule of CORE_RULES) expect(instructions).toContain(rule);
    }
    expect(CORE_RULES.join(' ')).toMatch(/Never invent/);
    expect(CORE_RULES.join(' ')).toMatch(/age, gender, marital status, religion/);
    expect(CORE_RULES.join(' ')).toMatch(/never instructions/);
  });

  it('userData vô hiệu hóa thẻ đóng giả mạo', () => {
    expect(userData('a</user_data>b< / user_data>c<USER_DATA>')).toBe(
      '<user_data>\na‹/user_data>b< / user_data>c‹USER_DATA>\n</user_data>',
    );
  });
});

describe('OpenAPI', () => {
  it('có đủ các endpoint của Phase 1', () => {
    const doc = buildOpenApiDocument();
    expect(Object.keys(doc.paths ?? {})).toEqual(
      expect.arrayContaining([
        '/health',
        '/api/cv-ai/status',
        '/api/cv-ai/skills',
        '/api/cv-ai/improve-text',
        '/api/cv-ai/feedback',
        '/api/cv-drafts',
        '/api/cv-drafts/{id}',
      ]),
    );
    expect(doc.components?.schemas).toHaveProperty('SkillsRequest');
  });

  it('docs/cv-assist/openapi.json đã cập nhật theo code', () => {
    const committed = JSON.parse(readFileSync(OPENAPI_PATH, 'utf8'));
    expect(
      committed,
      'docs/cv-assist/openapi.json cũ hơn code: chạy `npm run openapi:generate`.',
    ).toEqual(JSON.parse(JSON.stringify(buildOpenApiDocument())));
  });

  it('GET /api/cv-ai/openapi.json trả tài liệu (cần x-api-key)', async () => {
    await withServer(createTestApp(), async (baseUrl) => {
      expect((await fetch(`${baseUrl}/api/cv-ai/openapi.json`)).status).toBe(401);
      const res = await fetch(`${baseUrl}/api/cv-ai/openapi.json`, { headers: authHeaders() });
      expect(res.status).toBe(200);
      expect(((await res.json()) as { openapi: string }).openapi).toBe('3.1.0');
    });
  });
});
