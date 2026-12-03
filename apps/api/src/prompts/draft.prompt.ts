import type { Language, Template, YearsBucket } from '@cv-assist/cv-schema';
import { z } from 'zod';
import { userData } from './shared/data-block.js';
import { OUTPUT_LANGUAGE_RULE, buildInstructions } from './shared/rules.js';
import { EXPERIENCE_LEVEL, VIETNAM_MARKET_NAMES, NO_LEVEL_WORDS } from './shared/skills-rules.js';

/** Schema đầu ra của model: phẳng, đơn giản để model nhỏ làm tốt. */
export const DraftLlmOutputSchema = z.object({
  titles: z.array(z.string()).describe('3 job titles'),
  summaries: z.array(z.string()).describe('3 career objective drafts'),
  professional: z.array(z.string()).describe('6–8 job-specific hard skills'),
  tools: z.array(z.string()).describe('4–6 software or tools'),
  soft: z.array(z.string()).describe('3–5 soft skills'),
  certifications: z
    .array(z.object({ name: z.string(), issuer: z.string() }))
    .describe('up to 4 well-known certifications'),
});
export type DraftLlmOutput = z.output<typeof DraftLlmOutputSchema>;

const TEMPLATE_TONE: Record<Template, string> = {
  modern: 'Tone: modern, clear and professional.',
  professional: 'Tone: formal and professional.',
  creative: 'Tone: warmer and more personal, but still professional.',
  ats: 'Tone: plain and keyword-rich so that applicant tracking systems (ATS) can read it; no decorative language.',
};

export interface DraftPromptInput {
  industry: string;
  specialization: string;
  years: YearsBucket;
  yearsOfExperience: number;
  template: Template;
  language: Language;
}

export const draftPrompt = {
  feature: 'draft',
  tier: 'main',
  thinking: 'lowest',
  schema: DraftLlmOutputSchema,

  build(input: DraftPromptInput): { instructions: string; prompt: string } {
    const instructions = buildInstructions({
      languageRule: OUTPUT_LANGUAGE_RULE[input.language],
      task: [
        'A job seeker is starting a new CV for the target role in <user_data>. You only know the role, the experience level and the CV template; they have not written anything else yet.',
        'titles: 3 job titles they could put under their name, matching the experience level.',
        'summaries: 3 different career objective drafts. Each is ONE paragraph of 2–3 sentences (40–70 words): who they are, their main strengths, what they want next. Do not start with "Tôi"/"Em"/"I". You may mention the years of experience given; never invent employers, achievements or other numbers. Use square-bracket placeholders for details only the candidate knows, e.g. [tên công ty] / [company name], [lĩnh vực chính] / [key area].',
        TEMPLATE_TONE[input.template],
        'professional (6–8), tools (4–6), soft (3–5): skills for this role, short names of 1–5 words, no duplicates.',
        VIETNAM_MARKET_NAMES,
        NO_LEVEL_WORDS,
        'certifications: up to 4 real, widely recognised certifications that employers in Vietnam value for this role (e.g. accounting: "Chứng chỉ Kế toán trưởng", "ACCA"; IT: "AWS Certified Cloud Practitioner"). issuer is the issuing organisation if well known, otherwise an empty string. Never invent certifications.',
      ],
    });
    const prompt = [
      'Target role:',
      userData(`Industry: ${input.industry}\nSpecialization: ${input.specialization}`),
      `Experience: ${input.yearsOfExperience} years (${EXPERIENCE_LEVEL[input.years]})`,
    ].join('\n');
    return { instructions, prompt };
  },
} as const;
