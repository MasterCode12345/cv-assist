/**
 * npm run smoke:cv-ai: gọi model THẬT qua đúng các endpoint /api/cv-ai/skills và
 * /api/cv-ai/improve-text (đủ 4 action) với DỮ LIỆU GIẢ, in kết quả để đánh giá chất lượng
 * tiếng Việt. Cần: key trong .env, `npm run db:up`, `npm run db:migrate`.
 * Mỗi lần chạy tốn khoảng 5 lượt gọi model và dùng một x-user-id mới.
 */
import type { AddressInfo } from 'node:net';
import {
  IMPROVE_ACTION_LABELS,
  type ErrorResponse,
  type ImproveAction,
  type SkillsResponse,
} from '@cv-assist/cv-schema';
import { eq, inArray } from 'drizzle-orm';
import { createApp } from '../app.js';
import { createContainer } from '../container.js';
import { cvAiCache, cvAiRequests } from '../db/schema.js';
import { createLogger } from '../lib/logger.js';
import { PROMPT_VERSION, skillsPrompt } from '../prompts/index.js';
import { skillsCacheKey } from '../services/cache-key.js';
import { loadScriptEnv } from './script-env.js';

// ---- Dữ liệu GIẢ (không phải CV thật) -----------------------------------------------------
const SKILLS_INPUT = {
  industry: 'Kế toán – Kiểm toán',
  specialization: 'Kế toán tổng hợp',
  yearsOfExperience: 3,
  language: 'vi' as const,
  existingSkills: ['Excel'],
};

const IMPROVE_CASES: Array<{ action: ImproveAction; language: 'vi' | 'en'; text: string }> = [
  {
    action: 'fix',
    language: 'vi',
    text: 'Toi co 3 nam kinh nghiem lam ke toan tong hop tai mot cong ty thuong mai, chiu trach nhiem lap bao cao tai chinh hang thang va quyết toán thuế cuoi nam. Thanh thao Excel va phan mem MISA.',
  },
  {
    action: 'professional',
    language: 'vi',
    text: 'Mình làm kế toán ở công ty cũ được 3 năm, lo hết sổ sách với báo cáo thuế, sếp khen làm nhanh và ít sai. Ngoài ra mình còn hay chỉ mấy bạn mới vào làm quen việc.',
  },
  {
    action: 'shorten',
    language: 'vi',
    text: 'Trong quá trình làm việc tại công ty, tôi chịu trách nhiệm theo dõi và đối chiếu công nợ phải thu, phải trả với khách hàng và nhà cung cấp hằng tháng, đồng thời lập các báo cáo tài chính định kỳ theo quý và theo năm để trình ban giám đốc xem xét. Ngoài ra, tôi cũng phụ trách kê khai và quyết toán các loại thuế như thuế giá trị gia tăng, thuế thu nhập doanh nghiệp và thuế thu nhập cá nhân, đồng thời phối hợp với kiểm toán độc lập trong các đợt kiểm toán cuối năm để đảm bảo số liệu chính xác và nộp đúng hạn.',
  },
  {
    action: 'translate',
    language: 'en',
    text: 'Kế toán tổng hợp với 3 năm kinh nghiệm trong lĩnh vực thương mại. Thành thạo lập báo cáo tài chính, quyết toán thuế và đối chiếu công nợ. Mong muốn phát triển lên vị trí kế toán trưởng trong [số năm] năm tới.',
  },
];

// ---- Chạy -------------------------------------------------------------------------------
const env = loadScriptEnv('smoke:cv-ai');
const logger = createLogger({ silent: true });
const { database, stores, ai } = createContainer(env, logger);
if (!ai) throw new Error('unreachable: loadScriptEnv đã kiểm tra CV_AI_ENABLED');

if (!(await database.ping())) {
  console.error('Không kết nối được Postgres. Chạy: npm run db:up && npm run db:migrate');
  process.exit(1);
}

const app = createApp({ env, logger, stores, ai, checkDb: () => database.ping() });
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const userId = `smoke-${Date.now()}`;
const requestIds: string[] = [];
let failures = 0;

const line = (text = '') => console.log(text);
const indent = (text: string, prefix = '    ') =>
  text
    .split('\n')
    .map((l) => prefix + l)
    .join('\n');

async function call<T>(
  path: string,
  body: unknown,
): Promise<{ ok: true; data: T } | { ok: false; error: ErrorResponse['error']; status: number }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.CV_AI_SERVICE_API_KEY,
      'x-user-id': userId,
    },
    body: JSON.stringify(body),
  });
  const requestId = res.headers.get('x-cv-ai-request-id');
  if (requestId) requestIds.push(requestId);
  const json = (await res.json()) as T | ErrorResponse;
  if (!res.ok) {
    failures++;
    return { ok: false, error: (json as ErrorResponse).error, status: res.status };
  }
  return { ok: true, data: json as T };
}

async function stats(requestId: string): Promise<string> {
  const [row] = await database.db.select().from(cvAiRequests).where(eq(cvAiRequests.id, requestId));
  if (!row) return '(chưa thấy dòng log)';
  const model = row.fallbackFrom
    ? `${row.model} ⚠ ĐÃ CHUYỂN từ ${row.fallbackFrom} (model chính quá tải/hết giờ)`
    : row.model;
  return `${model} · ${row.latencyMs} ms · token vào ${row.inputTokens ?? '-'} / ra ${row.outputTokens ?? '-'} · ${row.status}`;
}

try {
  line('════════ Smoke test cv-assist: gọi model THẬT với dữ liệu GIẢ ════════');
  line(
    `Provider: ${env.CV_AI_PROVIDER} · main: ${env.CV_AI_MODEL} · fast: ${env.CV_AI_MODEL_FAST} · prompt ${PROMPT_VERSION}`,
  );
  line(`x-user-id: ${userId}`);

  // Xóa cache của bộ tham số smoke để lần gọi đầu luôn đi tới model
  const { provider, modelId } = ai.describe(skillsPrompt.tier);
  const { key } = skillsCacheKey(SKILLS_INPUT, {
    promptVersion: PROMPT_VERSION,
    provider,
    model: modelId,
  });
  await database.db.delete(cvAiCache).where(eq(cvAiCache.key, key));

  line();
  line(
    `[1] /skills · ${SKILLS_INPUT.industry} / ${SKILLS_INPUT.specialization} · ${SKILLS_INPUT.yearsOfExperience} năm · tiếng Việt · đã có: ${SKILLS_INPUT.existingSkills.join(', ')}`,
  );
  const first = await call<SkillsResponse>('/api/cv-ai/skills', SKILLS_INPUT);
  if (first.ok) {
    line(`    Chuyên môn : ${first.data.professional.join(' · ')}`);
    line(`    Công cụ    : ${first.data.tools.join(' · ')}`);
    line(`    Kỹ năng mềm: ${first.data.soft.join(' · ')}`);
    line(`    → ${await stats(first.data.requestId)} · cached=${first.data.cached}`);
  } else {
    line(`    ✘ HTTP ${first.status} ${first.error.code}: ${first.error.message}`);
  }

  line();
  line('[2] /skills lần 2, cùng tham số → phải lấy từ cache');
  const second = await call<SkillsResponse>('/api/cv-ai/skills', SKILLS_INPUT);
  if (second.ok) {
    const [entry] = await database.db.select().from(cvAiCache).where(eq(cvAiCache.key, key));
    line(
      `    cached=${second.data.cached} · hit_count=${entry?.hitCount ?? '-'} · ${await stats(second.data.requestId)}`,
    );
  } else {
    line(`    ✘ HTTP ${second.status} ${second.error.code}: ${second.error.message}`);
  }

  for (const [index, testCase] of IMPROVE_CASES.entries()) {
    line();
    const target =
      testCase.action === 'translate'
        ? ` → ${testCase.language === 'en' ? 'tiếng Anh' : 'tiếng Việt'}`
        : '';
    line(
      `[${index + 3}] /improve-text · ${testCase.action} (${IMPROVE_ACTION_LABELS[testCase.action]}${target})`,
    );
    line('    Trước:');
    line(indent(testCase.text, '      '));
    const result = await call<{ requestId: string; text: string }>(
      '/api/cv-ai/improve-text',
      testCase,
    );
    if (result.ok) {
      line('    Sau:');
      line(indent(result.data.text, '      '));
      line(`    → ${await stats(result.data.requestId)}`);
    } else {
      line(`    ✘ HTTP ${result.status} ${result.error.code}: ${result.error.message}`);
    }
  }

  const rows = requestIds.length
    ? await database.db.select().from(cvAiRequests).where(inArray(cvAiRequests.id, requestIds))
    : [];
  line();
  line('════════ Tổng kết ════════');
  line(
    `Số request: ${requestIds.length} · số dòng cv_ai_requests: ${rows.length} · lỗi: ${failures}`,
  );
  const tokensIn = rows.reduce((sum, r) => sum + (r.inputTokens ?? 0), 0);
  const tokensOut = rows.reduce((sum, r) => sum + (r.outputTokens ?? 0), 0);
  line(`Tổng token: vào ${tokensIn} / ra ${tokensOut} (ra gồm cả token suy nghĩ)`);
  const fallbacks = rows.filter((r) => r.fallbackFrom);
  line(
    fallbacks.length
      ? `Tự chuyển model: ${fallbacks.length} request (${[...new Set(fallbacks.map((r) => `${r.fallbackFrom} → ${r.model}`))].join(', ')})`
      : 'Tự chuyển model: không có request nào phải chuyển.',
  );
} finally {
  server.close();
  await database.close();
}
process.exit(failures > 0 ? 1 : 0);
