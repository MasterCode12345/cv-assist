/**
 * Ghi prompts.lock.json (mã băm của toàn bộ prompt). Từ chối nếu prompt đã đổi mà
 * PROMPT_VERSION chưa tăng, để mỗi phiên bản trong cv_ai_requests ứng với đúng một bộ prompt.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { currentPromptLock } from '../prompts/index.js';

const lockPath = fileURLToPath(new URL('../prompts/prompts.lock.json', import.meta.url));
const current = currentPromptLock();
const previous = existsSync(lockPath)
  ? (JSON.parse(readFileSync(lockPath, 'utf8')) as { promptVersion: string; hash: string })
  : null;

if (
  previous &&
  previous.promptVersion === current.promptVersion &&
  previous.hash !== current.hash
) {
  console.error(
    `Prompt đã thay đổi nhưng PROMPT_VERSION vẫn là "${current.promptVersion}".\n` +
      'Tăng PROMPT_VERSION trong src/prompts/version.ts và ghi vào CHANGELOG.md trước.',
  );
  process.exit(1);
}
writeFileSync(lockPath, `${JSON.stringify(current, null, 2)}\n`);
console.log(`Đã khóa prompt phiên bản ${current.promptVersion} (${current.hash.slice(0, 12)}…)`);
