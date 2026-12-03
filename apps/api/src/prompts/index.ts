import { IMPROVE_ACTIONS, LANGUAGES } from '@cv-assist/cv-schema';
import { z } from 'zod';
import { sha256Hex, stableStringify } from '../lib/hash.js';
import { improveTextPrompt } from './improve-text.prompt.js';
import { skillsPrompt } from './skills.prompt.js';
import { PROMPT_VERSION } from './version.js';

export { PROMPT_VERSION } from './version.js';
export { improveTextPrompt } from './improve-text.prompt.js';
export { skillsPrompt } from './skills.prompt.js';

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
  }
  parts.push(stableStringify(z.toJSONSchema(skillsPrompt.schema)));
  parts.push(stableStringify(z.toJSONSchema(improveTextPrompt.schema)));
  return parts.join('\n---\n');
}

export function currentPromptLock(): { promptVersion: string; hash: string } {
  return { promptVersion: PROMPT_VERSION, hash: sha256Hex(renderPromptsForLock()) };
}
