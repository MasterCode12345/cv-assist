/**
 * npm run cv-ai:check [-- --tier=main|fast]: gọi thử một request rất nhỏ cho từng tier (main, fast)
 * để xác nhận key và tên model còn dùng được. Không gửi dữ liệu CV nào.
 * Dùng đúng chính sách retry như khi chạy thật (tối đa 2 lần thử lại).
 */
import { z } from 'zod';
import { AiFailure } from '../ai/errors.js';
import { createAiGateway } from '../ai/gateway.js';
import { createModelRegistry, type ModelTier } from '../ai/providers.js';
import { lowestThinkingOptions } from '../ai/thinking.js';
import { createLogger } from '../lib/logger.js';
import { loadScriptEnv } from './script-env.js';

const env = loadScriptEnv('cv-ai:check');
const gateway = createAiGateway(createModelRegistry(env), {
  logger: createLogger({ silent: true }),
});
let failed = false;
const tierArg = process.argv.find((a) => a.startsWith('--tier='))?.slice('--tier='.length);
const tiers: ModelTier[] = tierArg === 'main' || tierArg === 'fast' ? [tierArg] : ['fast', 'main'];

for (const tier of tiers) {
  const { provider, modelId } = gateway.describe(tier);
  const startedAt = performance.now();
  try {
    const result = await gateway.generateStructured({
      tier,
      thinking: 'lowest',
      timeoutMs: 30_000,
      instructions: 'Reply with ok = true.',
      prompt: 'ping',
      schema: z.object({ ok: z.boolean() }),
    });
    const ms = Math.round(performance.now() - startedAt);
    const thinking = JSON.stringify(lowestThinkingOptions(provider, modelId) ?? 'mặc định');
    console.log(
      `✔ ${tier.padEnd(4)} ${provider}/${modelId}: ok=${result.output.ok} · ${ms} ms · token vào ${result.usage.inputTokens} / ra ${result.usage.outputTokens} · thinking ${thinking}`,
    );
  } catch (error) {
    failed = true;
    const ms = Math.round(performance.now() - startedAt);
    const code = error instanceof AiFailure ? error.code : 'UNKNOWN';
    const status = error instanceof AiFailure ? (error.meta.providerStatus ?? '-') : '-';
    const attempts = error instanceof AiFailure ? error.meta.attempts : '-';
    console.error(
      `✘ ${tier.padEnd(4)} ${provider}/${modelId}: ${code} (HTTP ${status}) · ${attempts} lần gọi · ${ms} ms`,
    );
  }
}
process.exit(failed ? 1 : 0);
