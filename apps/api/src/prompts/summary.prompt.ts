import {
  FLUENCY_LABELS,
  yearsBucket,
  type CvCompact,
  type Language,
  type SummaryTone,
} from '@cv-assist/cv-schema';
import { userData } from './shared/data-block.js';
import { EXPERIENCE_RANGE_RULE, experienceRangeLine } from './shared/experience.js';
import { NEUTRAL_PERSON_RULE, OUTPUT_LANGUAGE_RULE, buildInstructions } from './shared/rules.js';

const TONE: Record<SummaryTone, string> = {
  professional: 'Tone: professional and neutral.',
  friendly: 'Tone: warm and approachable, still professional.',
  confident: 'Tone: confident and results-oriented, highlighting strengths.',
};

const date = (value: string, isCurrent: boolean) => (isCurrent ? 'now' : value || '?');

/**
 * Trình bày CV rút gọn dạng văn bản có cấu trúc (model nhỏ đọc dạng này tốt hơn JSON).
 * Chỉ dùng dữ liệu của toCompactCv: không có họ tên, liên hệ, ngày sinh, giới tính.
 */
export function renderCompactCv(cv: CvCompact): string {
  const lines: string[] = [];
  const { industry, specialization, yearsOfExperience } = cv.target;
  if (industry || specialization) {
    lines.push(`Target field: ${[industry, specialization].filter(Boolean).join(' / ')}`);
  }
  // Nhóm năm chọn ở định hướng: khoảng bằng chữ ("3–5 years"), không phải số đại diện của nhóm (3)
  if (yearsOfExperience !== null) {
    lines.push(`Years of experience: ${experienceRangeLine(yearsBucket(yearsOfExperience))}`);
  }
  if (cv.label) lines.push(`Current title: ${cv.label}`);
  if (cv.summary) lines.push(`Current objective (draft): ${cv.summary}`);
  if (cv.work.length) {
    lines.push('Experience:');
    for (const w of cv.work) {
      lines.push(
        `- ${[w.position, w.company].filter(Boolean).join(' at ')} (${date(w.startDate, false)} – ${date(w.endDate, w.isCurrent)})`,
      );
      if (w.summary) lines.push(`  ${w.summary}`);
      for (const h of w.highlights) lines.push(`  • ${h}`);
    }
  }
  if (cv.projects.length) {
    lines.push('Projects:');
    for (const p of cv.projects) {
      lines.push(`- ${[p.name, p.role].filter(Boolean).join(' – ')}`);
      if (p.description) lines.push(`  ${p.description}`);
      for (const h of p.highlights) lines.push(`  • ${h}`);
    }
  }
  if (cv.education.length) {
    lines.push('Education:');
    for (const e of cv.education) {
      lines.push(`- ${[e.studyType, e.area, e.institution].filter(Boolean).join(', ')}`);
    }
  }
  if (cv.skills.length) lines.push(`Skills: ${cv.skills.join(', ')}`);
  if (cv.languages.length) {
    const langs = cv.languages.map((l) =>
      [l.language, l.fluency ? FLUENCY_LABELS.en[l.fluency] : '', l.certificate]
        .filter(Boolean)
        .join(' – '),
    );
    lines.push(`Languages: ${langs.join('; ')}`);
  }
  if (cv.certificates.length) lines.push(`Certificates: ${cv.certificates.join(', ')}`);
  if (cv.awards.length) lines.push(`Awards: ${cv.awards.join(', ')}`);
  return lines.join('\n') || '(The CV is still empty.)';
}

export interface SummaryPromptInput {
  cv: CvCompact;
  targetTitle: string;
  tone: SummaryTone;
  language: Language;
}

/** /summary: trả văn bản thuần (stream), không có schema đầu ra. */
export const summaryPrompt = {
  feature: 'summary',
  tier: 'main',
  thinking: 'lowest',

  build(input: SummaryPromptInput): { instructions: string; prompt: string } {
    const instructions = buildInstructions({
      languageRule: OUTPUT_LANGUAGE_RULE[input.language],
      task: [
        'Write the career objective (summary) section for the CV in <user_data>.',
        'Exactly ONE paragraph of 2–4 sentences (50–90 words). No heading, no bullet points, no quotation marks, no markdown.',
        'Start with the role and years of experience if known, then 2–3 key strengths taken from the CV, then what the candidate wants to contribute next.',
        'Use only facts from <user_data>. Never invent employers, achievements, tools or numbers; if a sentence needs a number that is not given, use a square-bracket placeholder.',
        `Years of experience: a specific number only if the candidate wrote it in <user_data> (for example in the current objective). ${EXPERIENCE_RANGE_RULE}`,
        NEUTRAL_PERSON_RULE,
        'Mention a degree or school only if it is listed under Education in <user_data>, with the same wording.',
        'Do not use first-person pronouns ("Tôi", "Em", "I").',
        TONE[input.tone],
      ],
    });
    const title = input.targetTitle || input.cv.label || input.cv.target.specialization;
    const prompt = [
      title ? `Target title: ${title}` : 'Target title: (not given)',
      'CV:',
      userData(renderCompactCv(input.cv)),
    ].join('\n');
    return { instructions, prompt };
  },
} as const;
