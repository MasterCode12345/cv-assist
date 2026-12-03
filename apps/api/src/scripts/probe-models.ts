/**
 * npm run cv-ai:probe -- --models=gemini-3.8-flash,gemini-3.6-flash [--action=professional] [--timeout=90000]
 *
 * Đo nhanh nhiều model với ĐÚNG prompt /improve-text và DỮ LIỆU GIẢ: mỗi model gọi MỘT lần,
 * không retry, để thấy hành vi thật (lỗi 503/429, thời gian phản hồi, số token).
 * Dùng khi chọn CV_AI_MODEL / CV_AI_MODEL_FAST. Không ghi vào database. Mỗi model tốn 1 lượt gọi.
 */
import { IMPROVE_ACTIONS, type ImproveAction } from '@cv-assist/cv-schema';
import { AiFailure } from '../ai/errors.js';
import { createAiGateway } from '../ai/gateway.js';
import { createModelRegistry } from '../ai/providers.js';
import { lowestThinkingOptions } from '../ai/thinking.js';
import { createLogger } from '../lib/logger.js';
import { improveTextPrompt } from '../prompts/index.js';
import { loadScriptEnv } from './script-env.js';

const FAKE_TEXT: Record<ImproveAction, string> = {
  fix: 'Toi co 3 nam kinh nghiem lam ke toan tong hop, chiu trach nhiem lap bao cao tai chinh hang thang.',
  professional:
    'Mình làm kế toán ở công ty cũ được 3 năm, lo hết sổ sách với báo cáo thuế, sếp khen làm nhanh và ít sai. Ngoài ra mình còn hay chỉ mấy bạn mới vào làm quen việc.',
  shorten:
    'Trong quá trình làm việc tại công ty, tôi chịu trách nhiệm theo dõi và đối chiếu công nợ phải thu, phải trả với khách hàng và nhà cung cấp hằng tháng, đồng thời lập các báo cáo tài chính định kỳ theo quý và theo năm để trình ban giám đốc xem xét.',
  translate:
    'Kế toán tổng hợp với 3 năm kinh nghiệm trong lĩnh vực thương mại. Thành thạo lập báo cáo tài chính, quyết toán thuế và đối chiếu công nợ.',
};

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

const env = loadScriptEnv('cv-ai:probe');
const models = (arg('models') ?? '')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
const action = (arg('action') ?? 'professional') as ImproveAction;
const timeoutMs = Number(arg('timeout') ?? 90_000);
if (models.length === 0 || !IMPROVE_ACTIONS.includes(action)) {
  console.error(
    'Dùng: npm run cv-ai:probe -- --models=a,b [--action=professional] [--timeout=90000]',
  );
  process.exit(1);
}

const language = action === 'translate' ? 'en' : 'vi';
const prompt = improveTextPrompt.build({ text: FAKE_TEXT[action], action, language });

for (const modelId of models) {
  const gateway = createAiGateway(createModelRegistry({ ...env, CV_AI_MODEL: modelId }), {
    logger: createLogger({ silent: true }),
    retry: { maxRetries: 0, baseDelayMs: 0, maxDelayMs: 0 },
  });
  const thinking = JSON.stringify(
    lowestThinkingOptions(env.CV_AI_PROVIDER, modelId)?.google?.thinkingConfig ?? 'mặc định',
  );
  const startedAt = performance.now();
  const record: Record<string, unknown> = { at: new Date().toISOString(), model: modelId, action };
  try {
    const result = await gateway.generateStructured({
      tier: 'main',
      thinking: 'lowest',
      timeoutMs,
      schema: improveTextPrompt.schema,
      ...prompt,
    });
    Object.assign(record, {
      ok: true,
      ms: Math.round(performance.now() - startedAt),
      tokensIn: result.usage.inputTokens,
      tokensOut: result.usage.outputTokens,
      output: result.output.text,
    });
  } catch (error) {
    Object.assign(record, {
      ok: false,
      ms: Math.round(performance.now() - startedAt),
      code: error instanceof AiFailure ? error.code : 'UNKNOWN',
      providerStatus: error instanceof AiFailure ? (error.meta.providerStatus ?? null) : null,
      // Tên lớp lỗi (không có message): phân biệt lỗi mạng với lỗi do provider trả về
      errorName: error instanceof AiFailure ? error.meta.errorName : 'unknown',
    });
  }
  const status = record.ok
    ? `OK ${record.ms} ms · token vào ${record.tokensIn} / ra ${record.tokensOut}`
    : `LỖI ${record.code} (HTTP ${record.providerStatus ?? '-'}, ${record.errorName}) sau ${record.ms} ms`;
  console.log(`${modelId.padEnd(24)} thinking ${thinking.padEnd(26)} ${status}`);
  if (record.ok) console.log(`    → ${String(record.output).replace(/\s+/g, ' ').slice(0, 220)}`);
  console.log(`PROBE_JSON ${JSON.stringify(record)}`);
}
