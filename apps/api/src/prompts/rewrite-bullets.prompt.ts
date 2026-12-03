import type { Language } from '@cv-assist/cv-schema';
import { z } from 'zod';
import { userData } from './shared/data-block.js';
import { OUTPUT_LANGUAGE_RULE, buildInstructions } from './shared/rules.js';

export const RewriteBulletsLlmOutputSchema = z.object({
  bullets: z.array(z.string()).describe('3–6 CV bullet points, one sentence each'),
});
export type RewriteBulletsLlmOutput = z.output<typeof RewriteBulletsLlmOutputSchema>;

const ACTION_VERBS: Record<Language, string> = {
  vi: '"Xây dựng", "Triển khai", "Tối ưu", "Quản lý", "Phân tích", "Đàm phán", "Hướng dẫn", "Lập"',
  en: '"Built", "Launched", "Reduced", "Managed", "Analysed", "Negotiated", "Mentored", "Prepared"',
};

export interface RewriteBulletsPromptInput {
  section: 'experience' | 'project';
  title: string;
  organization: string;
  text: string;
  language: Language;
}

export const rewriteBulletsPrompt = {
  feature: 'rewrite-bullets',
  tier: 'main',
  thinking: 'lowest',
  schema: RewriteBulletsLlmOutputSchema,

  build(input: RewriteBulletsPromptInput): { instructions: string; prompt: string } {
    const what = input.section === 'experience' ? 'a work experience' : 'a project';
    const instructions = buildInstructions({
      languageRule: OUTPUT_LANGUAGE_RULE[input.language],
      task: [
        `Rewrite the description of ${what} in <user_data> as CV bullet points.`,
        '3–6 bullets. Each bullet is one sentence of at most 25 words and starts with a strong action verb, e.g. ' +
          `${ACTION_VERBS[input.language]}.`,
        'Pattern: action verb + what was done + result or impact.',
        'Use ONLY facts from <user_data>. Never invent numbers, percentages, amounts, team sizes, durations or results. When a result would be stronger with a number that is not given, write a square-bracket placeholder instead, e.g. [X%], [số khách hàng] / [number of clients].',
        'Return each bullet as a separate array item, without bullet symbols or numbering.',
      ],
    });
    const header = [
      input.title ? `Role or project: ${input.title}` : '',
      input.organization ? `Organization: ${input.organization}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return {
      instructions,
      prompt: userData([header, `Description:\n${input.text}`].filter(Boolean).join('\n')),
    };
  },
} as const;
