import { SKILL_SUGGESTION_MAX, type Language, type YearsBucket } from '@cv-assist/cv-schema';
import { z } from 'zod';
import { userData } from './shared/data-block.js';
import { OUTPUT_LANGUAGE_RULE, buildInstructions } from './shared/rules.js';
import {
  EXPERIENCE_LEVEL,
  NO_GENERIC_PREFIX,
  NO_LEVEL_WORDS,
  VIETNAM_MARKET_NAMES,
} from './shared/skills-rules.js';

const RANGES = {
  professional: `${SKILL_SUGGESTION_MAX.professional - 2}–${SKILL_SUGGESTION_MAX.professional}`,
  tools: `${SKILL_SUGGESTION_MAX.tools - 3}–${SKILL_SUGGESTION_MAX.tools}`,
  soft: `${SKILL_SUGGESTION_MAX.soft - 2}–${SKILL_SUGGESTION_MAX.soft}`,
};

/** Schema đầu ra của model (nội bộ; API trả về SkillsResponseSchema sau khi làm sạch). */
export const SkillsLlmOutputSchema = z.object({
  professional: z
    .array(z.string())
    .describe(`${RANGES.professional} job-specific hard skills or domain knowledge`),
  tools: z.array(z.string()).describe(`${RANGES.tools} software, platforms or tools`),
  soft: z.array(z.string()).describe(`${RANGES.soft} soft skills`),
});
export type SkillsLlmOutput = z.output<typeof SkillsLlmOutputSchema>;

export interface SkillsPromptInput {
  industry: string;
  specialization: string;
  years: YearsBucket;
  language: Language;
}

export const skillsPrompt = {
  feature: 'skills',
  tier: 'fast',
  thinking: 'lowest',
  schema: SkillsLlmOutputSchema,

  build(input: SkillsPromptInput): { instructions: string; prompt: string } {
    const instructions = buildInstructions({
      languageRule: OUTPUT_LANGUAGE_RULE[input.language],
      task: [
        'Suggest skills the candidate could list in the Skills section of their CV, for the target role in <user_data>.',
        `professional: ${RANGES.professional} job-specific hard skills or domain knowledge, most important first.`,
        `tools: ${RANGES.tools} software, platforms, government systems or tools that employers in Vietnam actually require for this role.`,
        `soft: ${RANGES.soft} soft skills most relevant to this role.`,
        VIETNAM_MARKET_NAMES,
        'Each item is a short skill name of 1–5 words: no descriptions, numbering or trailing punctuation, and no duplicates across groups.',
        NO_LEVEL_WORDS,
        NO_GENERIC_PREFIX,
        'Match the experience level: leadership, mentoring or management skills only for senior levels; fundamentals for students and juniors.',
      ],
    });
    const prompt = [
      'Target role:',
      userData(`Industry: ${input.industry}\nSpecialization: ${input.specialization}`),
      `Experience level: ${EXPERIENCE_LEVEL[input.years]}`,
    ].join('\n');
    return { instructions, prompt };
  },
} as const;
