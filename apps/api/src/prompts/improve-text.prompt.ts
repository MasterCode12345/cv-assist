import type { ImproveAction, Language } from '@cv-assist/cv-schema';
import { z } from 'zod';
import type { ModelTier } from '../ai/providers.js';
import { TASK_TIMEOUTS, type TaskTimeout } from '../ai/timeouts.js';
import { userData } from './shared/data-block.js';
import { LANGUAGE_NAMES, OUTPUT_LANGUAGE_RULE, buildInstructions } from './shared/rules.js';

export const ImproveTextLlmOutputSchema = z.object({
  text: z.string().describe('The resulting text only'),
});
export type ImproveTextLlmOutput = z.output<typeof ImproveTextLlmOutputSchema>;

/**
 * Sửa chính tả và rút gọn là tác vụ nhẹ (model fast); viết chuyên nghiệp hơn và dịch cần
 * chất lượng câu chữ cao hơn (model main). Mọi action đều dùng mức suy nghĩ thấp nhất.
 */
export const IMPROVE_ACTION_TIER: Record<ImproveAction, ModelTier> = {
  fix: 'fast',
  shorten: 'fast',
  professional: 'main',
  translate: 'main',
};

const KEEP_STRUCTURE =
  'Keep the original structure exactly. If the input is a paragraph, return a paragraph: never turn it into bullet points or a list. If the input has bullet lines, return the same number of bullet lines with the same markers.';
const KEEP_PLACEHOLDERS =
  'Keep placeholders in square brackets such as [X%] or [số khách hàng] exactly as they are.';
const TRANSLATE_PLACEHOLDERS =
  'Placeholders in square brackets must stay placeholders: keep the square brackets but translate the words inside them, e.g. [số năm] → [number of years], [số khách hàng] → [number of clients], [number of users] → [số người dùng]; keep [X%] unchanged.';

function taskFor(action: ImproveAction, language: Language): string[] {
  switch (action) {
    case 'fix':
      return [
        'Correct the spelling, grammar and punctuation of the text in <user_data>. For Vietnamese text, also fix missing or wrong diacritics.',
        'Do not rephrase, reorder, shorten or add anything beyond what is needed to make the text correct. If the text is already correct, return it unchanged.',
        KEEP_STRUCTURE,
        KEEP_PLACEHOLDERS,
      ];
    case 'professional':
      return [
        'Rewrite the text in <user_data> so it reads professionally in a CV: concise, active voice, strong action verbs, no slang and no chatty first-person phrases.',
        'Keep every fact. Do not add achievements, numbers, tools or responsibilities that are not in the text.',
        KEEP_STRUCTURE,
        KEEP_PLACEHOLDERS,
      ];
    case 'shorten':
      return [
        'Make the text in <user_data> clearly shorter, about half to two thirds of its original length.',
        'Keep the key facts, numbers, tools and results; remove repetition and filler words.',
        KEEP_STRUCTURE,
        KEEP_PLACEHOLDERS,
      ];
    case 'translate':
      return [
        `Translate the text in <user_data> into ${LANGUAGE_NAMES[language]}.`,
        'Use natural CV phrasing in the target language instead of a literal translation.',
        'Keep names of companies, schools, products and technologies, numbers and dates unchanged.',
        KEEP_STRUCTURE,
        TRANSLATE_PLACEHOLDERS,
      ];
  }
}

export interface ImproveTextPromptInput {
  text: string;
  action: ImproveAction;
  /** Ngôn ngữ CV; với translate là ngôn ngữ đích. */
  language: Language;
}

export const improveTextPrompt = {
  feature: 'improve-text',
  thinking: 'lowest',
  schema: ImproveTextLlmOutputSchema,

  tierFor(action: ImproveAction): ModelTier {
    return IMPROVE_ACTION_TIER[action];
  },

  /** Thời gian chờ của tác vụ (xem ai/timeouts.ts). */
  timeoutsFor(action: ImproveAction): TaskTimeout {
    return TASK_TIMEOUTS[`improve-text:${action}`];
  },

  build(input: ImproveTextPromptInput): { instructions: string; prompt: string } {
    const languageRule =
      input.action === 'fix'
        ? 'Keep the original language of the text; never translate it. Vietnamese text must have complete and correct diacritics.'
        : OUTPUT_LANGUAGE_RULE[input.language];
    return {
      instructions: buildInstructions({
        languageRule,
        task: taskFor(input.action, input.language),
      }),
      prompt: userData(input.text),
    };
  },
} as const;
