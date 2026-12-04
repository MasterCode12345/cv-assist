import {
  CvCompactSchema,
  CvSchema,
  IMPROVE_ACTIONS,
  LANGUAGES,
  SUMMARY_TONES,
  reviewCv,
  type CvExperience,
} from '@cv-assist/cv-schema';
import { z } from 'zod';
import { sha256Hex, stableStringify } from '../lib/hash.js';
import { draftPrompt } from './draft.prompt.js';
import { improveTextPrompt } from './improve-text.prompt.js';
import { matchRequirementsPrompt, matchSummaryPrompt } from './match.prompt.js';
import { parsePrompt } from './parse.prompt.js';
import { renderReviewCv, reviewPrompt } from './review.prompt.js';
import { rewriteBulletsPrompt } from './rewrite-bullets.prompt.js';
import { skillsPrompt } from './skills.prompt.js';
import { summaryPrompt } from './summary.prompt.js';
import { translateCvPrompt } from './translate-cv.prompt.js';
import { PROMPT_VERSION } from './version.js';

export { PROMPT_VERSION } from './version.js';
export { draftPrompt } from './draft.prompt.js';
export { improveTextPrompt } from './improve-text.prompt.js';
export {
  matchRequirementsPrompt,
  matchSummaryPrompt,
  type MatchRequirementsLlmOutput,
  type MatchSummaryLlmOutput,
} from './match.prompt.js';
export { parsePrompt } from './parse.prompt.js';
export {
  renderReviewCv,
  reviewPrompt,
  type RenderedReviewCv,
  type ReviewLlmOutput,
} from './review.prompt.js';
export { rewriteBulletsPrompt } from './rewrite-bullets.prompt.js';
export { skillsPrompt } from './skills.prompt.js';
export { summaryPrompt } from './summary.prompt.js';
export { translateCvPrompt, type TranslateCvLlmOutput } from './translate-cv.prompt.js';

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

/** CV đầy đủ mẫu cho /review (mọi mục có dữ liệu giả cố định, id cố định). */
const LOCK_REVIEW_CV = CvSchema.parse({
  language: 'vi',
  target: { industry: '{industry}', specialization: '{specialization}', yearsOfExperience: 3 },
  basics: { name: '{name}', label: '{label}', email: 'x@example.com', summary: '{summary}' },
  work: [
    {
      id: 'w1',
      name: '{company}',
      position: '{position}',
      startDate: '2022-03',
      isCurrent: true,
      summary: '{work}',
      highlights: ['{h}'],
    },
  ],
  projects: [
    { id: 'p1', name: '{project}', role: '{role}', description: '{desc}', highlights: ['{ph}'] },
  ],
  activities: [{ id: 'a1', organization: '{org}', position: '{pos}', highlights: ['{ah}'] }],
  education: [
    { id: 'e1', institution: '{school}', area: '{area}', studyType: '{degree}', endDate: '2020' },
  ],
  skills: [{ id: 's1', name: '{skill}' }],
  languages: [{ id: 'l1', language: '{lang}', fluency: 'fluent', certificate: '{cert}' }],
  certificates: [{ id: 'c1', name: '{certificate}' }],
  awards: [{ id: 'aw1', title: '{award}' }],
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
  // /review: CV mẫu (dữ liệu giả cố định) để mã băm phủ cả cách trình bày CV và danh sách lỗi đã biết
  for (const language of LANGUAGES) {
    const cv = { ...LOCK_REVIEW_CV, language };
    parts.push(
      stableStringify(
        reviewPrompt.build({
          cvText: renderReviewCv(cv).text,
          language,
          failedChecks: reviewCv(cv, { now: new Date('2026-01-01') }).checks.filter(
            (c) => c.applicable && !c.passed,
          ),
        }),
      ),
    );
  }
  // /match và /translate-cv (Phase 6): dữ liệu giả cố định
  parts.push(stableStringify(matchRequirementsPrompt.build({ jobText: '{job}' })));
  for (const language of LANGUAGES) {
    const cv = { ...LOCK_REVIEW_CV, language };
    const experiences: Array<CvExperience | null> = [
      { kind: 'years', years: 3, source: 'summary' },
      { kind: 'range', bucket: '3-5' },
      null,
    ];
    for (const experience of experiences) {
      parts.push(
        stableStringify(
          matchSummaryPrompt.build({
            cvText: renderReviewCv(cv).text,
            language,
            jobTitle: '{title}',
            experience,
            matched: ['{matched}'],
            missing: ['{missing}'],
          }),
        ),
      );
    }
    parts.push(
      stableStringify(
        translateCvPrompt.build({
          items: [{ id: 'basics.summary', text: '{text}' }],
          to: language,
          keep: ['{name}'],
        }),
      ),
    );
  }
  for (const schema of [
    skillsPrompt.schema,
    improveTextPrompt.schema,
    draftPrompt.schema,
    rewriteBulletsPrompt.schema,
    parsePrompt.schema,
    reviewPrompt.schema,
    matchRequirementsPrompt.schema,
    matchSummaryPrompt.schema,
    translateCvPrompt.schema,
  ]) {
    parts.push(stableStringify(z.toJSONSchema(schema)));
  }
  return parts.join('\n---\n');
}

export function currentPromptLock(): { promptVersion: string; hash: string } {
  return { promptVersion: PROMPT_VERSION, hash: sha256Hex(renderPromptsForLock()) };
}
