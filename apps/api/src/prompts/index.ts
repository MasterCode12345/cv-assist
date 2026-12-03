import { CvCompactSchema, IMPROVE_ACTIONS, LANGUAGES, SUMMARY_TONES } from '@cv-assist/cv-schema';
import { z } from 'zod';
import { sha256Hex, stableStringify } from '../lib/hash.js';
import { draftPrompt } from './draft.prompt.js';
import { improveTextPrompt } from './improve-text.prompt.js';
import { parsePrompt } from './parse.prompt.js';
import { rewriteBulletsPrompt } from './rewrite-bullets.prompt.js';
import { skillsPrompt } from './skills.prompt.js';
import { summaryPrompt } from './summary.prompt.js';
import { PROMPT_VERSION } from './version.js';

export { PROMPT_VERSION } from './version.js';
export { draftPrompt } from './draft.prompt.js';
export { improveTextPrompt } from './improve-text.prompt.js';
export { parsePrompt } from './parse.prompt.js';
export { rewriteBulletsPrompt } from './rewrite-bullets.prompt.js';
export { skillsPrompt } from './skills.prompt.js';
export { summaryPrompt } from './summary.prompt.js';

/** CV rút gọn mẫu có đủ các mục, để mã băm phủ cả phần trình bày CV của /summary. */
const LOCK_CV = CvCompactSchema.parse({
  language: 'vi',
  target: { industry: '{industry}', specialization: '{specialization}', yearsOfExperience: 3 },
  label: '{label}',
  summary: '{summary}',
  work: [
    {
      position: '{position}',
      company: '{company}',
      startDate: '2022-03',
      isCurrent: true,
      summary: '{work}',
      highlights: ['{h}'],
    },
  ],
  education: [{ institution: '{school}', area: '{area}', studyType: '{degree}' }],
  skills: ['{skill}'],
  languages: [{ language: '{lang}', fluency: 'fluent', certificate: '{cert}' }],
  certificates: ['{certificate}'],
  projects: [{ name: '{project}', role: '{role}', description: '{desc}', highlights: ['{ph}'] }],
  awards: ['{award}'],
});

/**
 * Dựng toàn bộ prompt với tham số cố định (kèm schema đầu ra) để băm.
 * Test so mã băm với prompts.lock.json: đổi prompt mà không tăng PROMPT_VERSION sẽ bị báo.
 */
export function renderPromptsForLock(): string {
  const parts: string[] = [];
  for (const language of LANGUAGES) {
    parts.push(
      stableStringify(
        skillsPrompt.build({
          industry: '{industry}',
          specialization: '{specialization}',
          years: '3-5',
          language,
        }),
      ),
    );
    for (const action of IMPROVE_ACTIONS) {
      parts.push(stableStringify(improveTextPrompt.build({ text: '{text}', action, language })));
    }
    for (const template of ['modern', 'professional', 'creative', 'ats'] as const) {
      parts.push(
        stableStringify(
          draftPrompt.build({
            industry: '{industry}',
            specialization: '{specialization}',
            years: '3-5',
            yearsOfExperience: 3,
            template,
            language,
          }),
        ),
      );
    }
    for (const tone of SUMMARY_TONES) {
      parts.push(
        stableStringify(
          summaryPrompt.build({
            cv: { ...LOCK_CV, language },
            targetTitle: '{title}',
            tone,
            language,
          }),
        ),
      );
    }
    for (const section of ['experience', 'project'] as const) {
      parts.push(
        stableStringify(
          rewriteBulletsPrompt.build({
            section,
            title: '{title}',
            organization: '{org}',
            text: '{text}',
            language,
          }),
        ),
      );
    }
  }
  for (const kind of ['pdf', 'png'] as const) {
    parts.push(stableStringify(parsePrompt.build({ kind })));
  }
  for (const format of ['html', 'text'] as const) {
    parts.push(
      stableStringify(parsePrompt.build({ kind: 'docx', text: { format, value: '{cv}' } })),
    );
  }
  for (const schema of [
    skillsPrompt.schema,
    improveTextPrompt.schema,
    draftPrompt.schema,
    rewriteBulletsPrompt.schema,
    parsePrompt.schema,
  ]) {
    parts.push(stableStringify(z.toJSONSchema(schema)));
  }
  return parts.join('\n---\n');
}

export function currentPromptLock(): { promptVersion: string; hash: string } {
  return { promptVersion: PROMPT_VERSION, hash: sha256Hex(renderPromptsForLock()) };
}
