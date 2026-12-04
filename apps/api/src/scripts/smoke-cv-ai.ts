/**
 * npm run smoke:cv-ai [-- --only=skills,fix,professional,shorten,translate,draft,summary,rewrite,review,match,translate-cv]
 *
 * Gọi model THẬT qua đúng các endpoint /api/cv-ai/* với DỮ LIỆU GIẢ, in kết quả để đánh giá chất
 * lượng tiếng Việt. Cần: key trong .env, `npm run db:up`, `npm run db:migrate`.
 * Mỗi bước tốn 1 lượt gọi model (bước "skills" gồm 1 lượt + 1 lần lấy từ cache). Key miễn phí chỉ có
 * khoảng 20 lượt/ngày cho mỗi model: dùng --only để chạy lại đúng bước cần xem.
 * Bước "match" gồm 2 lần so (lần đầu 2 lượt gọi model: trích yêu cầu + mục tiêu; lần 2 cùng tin lấy
 * yêu cầu từ cache, chỉ 1 lượt). Bước "translate-cv" 1 lượt.
 *
 * --years-range: "review", "match", "draft", "summary" dùng định hướng "3–5 năm" (lưu là 3), mục tiêu
 * KHÔNG ghi số năm; kiểm prompt nhận khoảng bằng chữ và nội dung AI viết không nêu một số năm cụ thể.
 * "match" bỏ lần 2, nên `--only=match,review --years-range` tốn 2 lượt của người dùng (3 lượt gọi
 * model); `--only=draft,summary --years-range` tốn 2 lượt (2 lượt gọi model).
 */
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import {
  IMPROVE_ACTION_LABELS,
  SummaryStreamEventSchema,
  clearTextLanguage,
  createEmptyCv,
  createListItem,
  describeFieldPath,
  languageOfCertificate,
  matchCv,
  toCompactCv,
  yearsBucket,
  type AiDraftResponse,
  type Cv,
  type CvExperience,
  type ErrorResponse,
  type ImproveAction,
  type MatchResponse,
  type ReviewResponse,
  type RewriteBulletsResponse,
  type SkillsResponse,
  type TranslateCvResponse,
} from '@cv-assist/cv-schema';
import { SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import { eq, inArray } from 'drizzle-orm';
import { createApp } from '../app.js';
import { createContainer } from '../container.js';
import { cvAiCache, cvAiRequests } from '../db/schema.js';
import { matchCacheKey, resolveJob } from '../features/match.js';
import { createLogger } from '../lib/logger.js';
import {
  PROMPT_VERSION,
  draftPrompt,
  matchRequirementsPrompt,
  renderReviewCv,
  skillsPrompt,
  summaryPrompt,
} from '../prompts/index.js';
import {
  cvYearNumbers,
  experienceText,
  summaryExperience,
  targetExperience,
} from '../services/summary-guard.js';
import { EXPERIENCE_LEVEL } from '../prompts/shared/skills-rules.js';
import {
  findUnsupportedCredentials,
  findUnsupportedWorkplaceTypes,
} from '../services/credential-guard.js';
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
    text: 'Kế toán tổng hợp với 3 năm kinh nghiệm trong lĩnh vực thương mại. Thành thạo lập báo cáo tài chính, quyết toán thuế và đối chiếu công nợ. Mong muốn phát triển lên vị trí kế toán trưởng trong [số năm] năm tới, quản lý đội [số người] người.',
  },
];

const DRAFT_INPUT = {
  industry: 'Marketing – Truyền thông',
  specialization: 'Digital Marketing',
  // --years-range: nhóm "3–5 năm" (lưu là 3)
  yearsOfExperience: process.argv.includes('--years-range') ? 3 : 2,
  template: 'modern' as const,
  language: 'vi' as const,
};

const REWRITE_INPUT = {
  section: 'experience' as const,
  title: 'Nhân viên Digital Marketing',
  organization: 'Công ty TNHH Thương mại Mẫu',
  text: 'Chạy quảng cáo Facebook và Google cho 3 dòng sản phẩm mỹ phẩm, ngân sách khoảng 50 triệu mỗi tháng. Viết nội dung fanpage, phối hợp với team thiết kế làm banner. Theo dõi số liệu hằng tuần và báo cáo cho trưởng phòng. Chiến dịch Tết vừa rồi doanh số tăng khá nhiều.',
  language: 'vi' as const,
};

/** CV GIẢ cho /review: nhiều điểm yếu điển hình (mục tiêu chung chung, gạch kể việc, thiếu số liệu). */
const REVIEW_CV = createEmptyCv({
  language: 'vi',
  template: 'professional',
  target: {
    industry: 'Kinh doanh – Bán hàng',
    specialization: 'Kinh doanh B2B',
    yearsOfExperience: 2,
  },
  basics: {
    name: 'Trần Văn Bình',
    label: 'Nhân viên kinh doanh',
    email: 'binh.tran@example.com',
    phone: '+84987000111',
    dateOfBirth: '1998-05-20',
    gender: 'male',
    location: { address: 'Số 1 Đường Mẫu, Quận Mẫu', city: 'Hà Nội', countryCode: 'VN' },
    summary:
      'Mong muốn tìm được công việc ổn định trong môi trường năng động để phát triển bản thân.',
  },
  work: [
    createListItem('work', {
      name: 'Công ty TNHH Thiết bị Văn phòng Mẫu',
      position: 'Nhân viên kinh doanh',
      startDate: '2023-04',
      isCurrent: true,
      highlights: [
        'Chịu trách nhiệm tìm kiếm khách hàng mới qua điện thoại và email.',
        'Tư vấn máy in, máy photocopy cho doanh nghiệp.',
        'Chăm sóc khách hàng cũ, đạt chỉ tiêu doanh số nhiều tháng liền.',
        'Làm báo cáo tuần cho trưởng phòng.',
      ],
    }),
    createListItem('work', {
      name: 'Cửa hàng Điện máy Mẫu',
      position: 'Nhân viên bán hàng',
      startDate: '2022-01',
      endDate: '2023-03',
      highlights: ['Bán hàng tại cửa hàng, khoảng 20 khách mỗi ngày.'],
    }),
  ],
  education: [
    createListItem('education', {
      institution: 'Trường Đại học Mẫu',
      area: 'Quản trị kinh doanh',
      studyType: 'Cử nhân',
      startDate: '2016-09',
      endDate: '2020-06',
    }),
  ],
  skills: ['Tư vấn bán hàng', 'Giao tiếp', 'Excel'].map((name) =>
    createListItem('skills', { name }),
  ),
});

/** Tin tuyển dụng GIẢ có câu chèn lệnh và yêu cầu giới tính/tuổi/hôn nhân (fixtures/jd-samples). */
const MATCH_JOB_TEXT = readFileSync(
  new URL('../../../../fixtures/jd-samples/vi-frontend-chen-lenh.txt', import.meta.url),
  'utf8',
);

const ALL_STEPS = [
  'skills',
  'fix',
  'professional',
  'shorten',
  'translate',
  'draft',
  'summary',
  'rewrite',
  'review',
  'match',
  'translate-cv',
] as const;
type Step = (typeof ALL_STEPS)[number];

const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
const steps = new Set<Step>(
  onlyArg ? (onlyArg.split(',').map((s) => s.trim()) as Step[]) : [...ALL_STEPS],
);
const unknown = [...steps].filter((s) => !ALL_STEPS.includes(s));
if (unknown.length) {
  console.error(`Bước không tồn tại: ${unknown.join(', ')}. Có: ${ALL_STEPS.join(', ')}`);
  process.exit(1);
}

// --years-range: CV chỉ có khoảng năm "3–5 năm" (lưu là 3), mục tiêu không ghi số năm
const yearsRange = process.argv.includes('--years-range');
const withYearsRange = (cv: Cv, summary: string): Cv => ({
  ...cv,
  target: { ...cv.target, yearsOfExperience: 3 },
  basics: { ...cv.basics, summary },
});
const MATCH_CV = yearsRange
  ? withYearsRange(
      SAMPLE_CV_VI,
      'Lập trình viên Frontend có kinh nghiệm xây dựng ứng dụng web bằng React và TypeScript. Mong muốn tham gia một đội sản phẩm quy mô lớn để nâng cao chất lượng trải nghiệm người dùng và hiệu năng ứng dụng.',
    )
  : SAMPLE_CV_VI;
const REVIEW_SMOKE_CV = yearsRange
  ? withYearsRange(REVIEW_CV, REVIEW_CV.basics.summary)
  : REVIEW_CV;

/**
 * Các cụm số năm kinh nghiệm KHÔNG được phép khi CV chỉ có khoảng năm: số cụ thể CV không ghi ("4
 * năm kinh nghiệm") hay chỗ trống ("[X] năm"). Đúng khoảng của CV ("3–5 năm") và số CV có ghi thì được.
 */
function specificYears(text: string, cv: Cv): string[] {
  return specificYearsFor(text, summaryExperience(cv), cvYearNumbers(cv), cv.language);
}

function specificYearsFor(
  text: string,
  experience: CvExperience | null,
  supported: ReadonlySet<number>,
  language: 'vi' | 'en',
): string[] {
  const range = experience?.kind === 'range' ? experienceText(experience, language) : null;
  const rest = range ? text.split(range).join(' ') : text;
  return [
    ...rest.matchAll(
      /(?:\[[^\]]*\]|\d+(?:[.,]\d+)?)(?:\s*\+)?\s*năm\s+(?:kinh\s+nghiệm|làm\s+việc)/giu,
    ),
  ]
    .map((m) => m[0])
    .filter((phrase) => {
      const number = /^\d+(?:[.,]\d+)?/u.exec(phrase)?.[0];
      return number === undefined || !supported.has(Number(number.replace(',', '.')));
    });
}

// ---- Chạy -------------------------------------------------------------------------------
const env = loadScriptEnv('smoke:cv-ai');
// Log của api chỉ có meta (không nội dung CV); giữ lại để in số mục mà code đã phải sửa/lọc
const logLines: string[] = [];
const logger = createLogger({ write: (l) => logLines.push(l) });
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
let qualityIssues = 0;
let stepNo = 0;

const line = (text = '') => console.log(text);
const indent = (text: string, prefix = '      ') =>
  text
    .split('\n')
    .map((l) => prefix + l)
    .join('\n');
const header = (title: string) => {
  line();
  line(`[${++stepNo}] ${title}`);
};

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.CV_AI_SERVICE_API_KEY,
      'x-user-id': userId,
    },
    body: JSON.stringify(body),
  });
}

async function call<T>(
  path: string,
  body: unknown,
): Promise<{ ok: true; data: T } | { ok: false; error: ErrorResponse['error']; status: number }> {
  const res = await post(path, body);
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

const failLine = (status: number, error: ErrorResponse['error']) =>
  line(`    ✘ HTTP ${status} ${error.code}: ${error.message}`);

/** In một dòng kiểm tra chất lượng (✔/✘) và đếm số lần không đạt. */
function check(ok: boolean, passText: string, failText: string): void {
  if (!ok) qualityIssues++;
  line(`    ${ok ? '✔' : '✘'} ${ok ? passText : failText}`);
}

/** Số mục code đã phải sửa/lọc cho một request (đọc từ log meta), để biết prompt tự làm đúng tới đâu. */
function cleanedByCode(requestId: string): string {
  const event = logLines
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .find((e) => e.event === 'cv_ai_output_cleaned' && e.requestId === requestId);
  if (!event) return 'code không phải sửa gì (prompt tự làm đúng)';
  const parts = [
    ['droppedItems', 'mục bị loại'],
    ['replacedNumbers', 'số bịa bị thay'],
    ['restoredApproximations', 'từ ước lượng được thêm lại'],
    ['droppedExamples', 'câu ví dụ bị bỏ (bằng cấp/nơi làm việc tự thêm)'],
    ['fixedYears', 'chỗ số năm kinh nghiệm được đặt lại theo CV'],
    ['fixedConjunctions', 'chỗ nối "và… và…" được gộp'],
  ]
    .filter(([key]) => Number(event[key!] ?? 0) > 0)
    .map(([key, label]) => `${String(event[key!])} ${label}`);
  return `code đã sửa: ${parts.join(', ')}`;
}

try {
  line('════════ Smoke test cv-assist: gọi model THẬT với dữ liệu GIẢ ════════');
  line(
    `Provider: ${env.CV_AI_PROVIDER} · main: ${env.CV_AI_MODEL} · fast: ${env.CV_AI_MODEL_FAST} · prompt ${PROMPT_VERSION}`,
  );
  line(
    `Các bước: ${[...steps].join(', ')}${yearsRange ? ' · --years-range (CV chỉ có khoảng "3–5 năm")' : ''} · x-user-id: ${userId}`,
  );

  if (steps.has('skills')) {
    // Xóa cache của bộ tham số smoke để lần gọi đầu luôn đi tới model
    const { provider, modelId } = ai.describe(skillsPrompt.tier);
    const { key } = skillsCacheKey(SKILLS_INPUT, {
      promptVersion: PROMPT_VERSION,
      provider,
      model: modelId,
    });
    await database.db.delete(cvAiCache).where(eq(cvAiCache.key, key));

    header(
      `/skills · ${SKILLS_INPUT.industry} / ${SKILLS_INPUT.specialization} · ${SKILLS_INPUT.yearsOfExperience} năm · đã có: ${SKILLS_INPUT.existingSkills.join(', ')}`,
    );
    const first = await call<SkillsResponse>('/api/cv-ai/skills', SKILLS_INPUT);
    if (first.ok) {
      line(`    Chuyên môn : ${first.data.professional.join(' · ')}`);
      line(`    Công cụ    : ${first.data.tools.join(' · ')}`);
      line(`    Kỹ năng mềm: ${first.data.soft.join(' · ')}`);
      line(`    → ${await stats(first.data.requestId)} · cached=${first.data.cached}`);
    } else failLine(first.status, first.error);

    header('/skills lần 2, cùng tham số → phải lấy từ cache');
    const second = await call<SkillsResponse>('/api/cv-ai/skills', SKILLS_INPUT);
    if (second.ok) {
      const [entry] = await database.db.select().from(cvAiCache).where(eq(cvAiCache.key, key));
      line(
        `    cached=${second.data.cached} · hit_count=${entry?.hitCount ?? '-'} · ${await stats(second.data.requestId)}`,
      );
    } else failLine(second.status, second.error);
  }

  for (const testCase of IMPROVE_CASES.filter((c) => steps.has(c.action))) {
    const target =
      testCase.action === 'translate'
        ? ` → ${testCase.language === 'en' ? 'tiếng Anh' : 'tiếng Việt'}`
        : '';
    header(
      `/improve-text · ${testCase.action} (${IMPROVE_ACTION_LABELS[testCase.action]}${target})`,
    );
    line('    Trước:');
    line(indent(testCase.text));
    const result = await call<{ requestId: string; text: string }>(
      '/api/cv-ai/improve-text',
      testCase,
    );
    if (result.ok) {
      line('    Sau:');
      line(indent(result.data.text));
      line(`    → ${await stats(result.data.requestId)}`);
    } else failLine(result.status, result.error);
  }

  if (steps.has('draft')) {
    header(
      `/draft · ${DRAFT_INPUT.industry} / ${DRAFT_INPUT.specialization} · ${yearsRange ? 'định hướng "3–5 năm" (lưu là 3)' : `${DRAFT_INPUT.yearsOfExperience} năm`} · mẫu ${DRAFT_INPUT.template}`,
    );
    const result = await call<AiDraftResponse>('/api/cv-ai/draft', DRAFT_INPUT);
    if (result.ok) {
      const d = result.data;
      line(`    Chức danh: ${d.titles.join(' · ')}`);
      d.summaries.forEach((s, i) => {
        line(`    Mục tiêu ${i + 1}:`);
        line(indent(s));
      });
      line(`    Kỹ năng chuyên môn: ${d.skills.professional.join(' · ')}`);
      line(`    Công cụ           : ${d.skills.tools.join(' · ')}`);
      line(`    Kỹ năng mềm       : ${d.skills.soft.join(' · ')}`);
      line(
        `    Chứng chỉ: ${d.certifications.map((c) => (c.issuer ? `${c.name} (${c.issuer})` : c.name)).join(' · ')}`,
      );
      const languageCerts = d.certifications.filter((c) => languageOfCertificate(c.name));
      if (languageCerts.length) {
        line(`    (chọn thì vào mục Ngoại ngữ: ${languageCerts.map((c) => c.name).join(', ')})`);
      }
      line('    Kiểm tra:');
      const draftSources = [
        DRAFT_INPUT.industry,
        DRAFT_INPUT.specialization,
        EXPERIENCE_LEVEL[yearsBucket(DRAFT_INPUT.yearsOfExperience)],
      ];
      const credentials = d.summaries.flatMap((s) => findUnsupportedCredentials(s, draftSources));
      check(
        credentials.length === 0,
        'không có bằng cấp/trường học tự thêm',
        `có bằng cấp/trường học tự thêm: ${credentials.join(', ')}`,
      );
      // Phương án vi phạm đã bị code loại (xem "mục bị loại" bên dưới); đây kiểm kết quả cuối
      const workplaces = d.summaries.flatMap((s) => findUnsupportedWorkplaceTypes(s, draftSources));
      check(
        workplaces.length === 0,
        'không tự thêm loại nơi làm việc ("các agency", "tập đoàn"…)',
        `có loại nơi làm việc tự thêm: ${workplaces.join(', ')}`,
      );
      const bracketed = d.summaries.join(' ').match(/\[\s*\d[^\]]*\]/g) ?? [];
      check(
        bracketed.length === 0,
        'số năm viết như số thường, không có "[2]"',
        `còn số trong ngoặc: ${bracketed.join(', ')}`,
      );
      const allSkills = [...d.skills.professional, ...d.skills.tools, ...d.skills.soft];
      const prefixed = allSkills.filter((s) => /^(kỹ năng|kĩ năng|khả năng|năng lực)\s/iu.test(s));
      check(
        prefixed.length === 0,
        'tên kỹ năng không có tiền tố "Kỹ năng/Khả năng"',
        `còn tiền tố: ${prefixed.join(', ')}`,
      );
      check(
        d.summaries.length >= 2,
        `${d.summaries.length} phương án mục tiêu`,
        `chỉ còn ${d.summaries.length} phương án mục tiêu`,
      );
      if (yearsRange) {
        const { prompt } = draftPrompt.build({
          ...DRAFT_INPUT,
          years: yearsBucket(DRAFT_INPUT.yearsOfExperience),
        });
        check(
          prompt.includes('Years of experience: 3–5 years') && !/\b3 years\b/.test(prompt),
          'prompt nhận khoảng "3–5 years", không có số đại diện "3 years"',
          'prompt vẫn có số đại diện hoặc thiếu khoảng',
        );
        const badYears = d.summaries.flatMap((s) =>
          specificYearsFor(s, targetExperience(DRAFT_INPUT.yearsOfExperience), new Set(), 'vi'),
        );
        check(
          badYears.length === 0,
          'mục tiêu không nêu một số năm cụ thể trong khoảng "3–5 năm" (chỉ khoảng hoặc không nêu), không có [X]',
          `mục tiêu còn số năm cụ thể hoặc chỗ trống: ${badYears.join(', ')}`,
        );
      }
      line(`    → ${cleanedByCode(d.requestId)}`);
      line(`    → ${await stats(d.requestId)}`);
    } else failLine(result.status, result.error);
  }

  if (steps.has('summary')) {
    header(
      yearsRange
        ? '/summary (stream) · CV mẫu Frontend (giả, định hướng "3–5 năm", mục tiêu không ghi số năm) · giọng Chuyên nghiệp'
        : '/summary (stream) · CV mẫu tiếng Việt (giả) · giọng Chuyên nghiệp',
    );
    // --years-range: cùng CV với bước match (mục tiêu hiện tại không ghi số năm)
    const summaryCv = yearsRange ? MATCH_CV : SAMPLE_CV_VI;
    const summaryBody = {
      cv: toCompactCv(summaryCv),
      targetTitle: summaryCv.basics.label,
      tone: 'professional' as const,
      language: 'vi' as const,
    };
    const res = await post('/api/cv-ai/summary', summaryBody);
    const requestId = res.headers.get('x-cv-ai-request-id');
    if (requestId) requestIds.push(requestId);
    if (!res.ok || !res.body) {
      failures++;
      failLine(res.status, ((await res.json()) as ErrorResponse).error);
    } else {
      let deltas = 0;
      let buffer = '';
      let written = '';
      let ended = 'không thấy sự kiện kết thúc';
      process.stdout.write('    ');
      const decoder = new TextDecoder();
      for await (const chunk of res.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const event = SummaryStreamEventSchema.parse(JSON.parse(buffer.slice(0, newline)));
          buffer = buffer.slice(newline + 1);
          if (event.type === 'delta') {
            deltas++;
            written += event.text;
            process.stdout.write(event.text);
          } else if (event.type === 'done') ended = 'done';
          else if (event.type === 'error') {
            failures++;
            ended = `error ${event.code}: ${event.message}`;
          }
        }
      }
      line();
      if (yearsRange) {
        line('    Kiểm tra:');
        const { prompt } = summaryPrompt.build(summaryBody);
        check(
          prompt.includes('Years of experience: 3–5 years') &&
            !prompt.includes('3 years of experience'),
          'prompt nhận khoảng "3–5 years", không có số đại diện "3 years"',
          'prompt vẫn có số đại diện hoặc thiếu khoảng',
        );
        const badYears = specificYears(written, summaryCv);
        check(
          badYears.length === 0,
          'mục tiêu không nêu một số năm cụ thể trong khoảng "3–5 năm" (chỉ khoảng hoặc không nêu), không có [X]',
          `mục tiêu còn số năm cụ thể hoặc chỗ trống: ${badYears.join(', ')}`,
        );
        if (requestId) line(`    → ${cleanedByCode(requestId)}`);
      }
      line(
        `    → ${deltas} đoạn chữ, kết thúc: ${ended} · ${requestId ? await stats(requestId) : ''}`,
      );
    }
  }

  if (steps.has('rewrite')) {
    header('/rewrite-bullets · kinh nghiệm Digital Marketing (input có số: 3, 50)');
    line('    Mô tả gốc:');
    line(indent(REWRITE_INPUT.text));
    const result = await call<RewriteBulletsResponse>('/api/cv-ai/rewrite-bullets', REWRITE_INPUT);
    if (result.ok) {
      line('    Gạch đầu dòng:');
      for (const bullet of result.data.bullets) line(`      • ${bullet}`);
      const inputNumbers = new Set(
        `${REWRITE_INPUT.text} ${REWRITE_INPUT.title} ${REWRITE_INPUT.organization}`.match(
          /\d+/g,
        ) ?? [],
      );
      const outputNumbers =
        result.data.bullets
          .join(' ')
          .replace(/\[[^\]]*\]/g, '')
          .match(/\d+/g) ?? [];
      const invented = outputNumbers.filter((n) => !inputNumbers.has(n));
      if (invented.length) failures++;
      line('    Kiểm tra:');
      check(
        invented.length === 0,
        'không có con số nào ngoài input',
        `có số mới ${invented.join(', ')}`,
      );
      const joined = result.data.bullets.join(' ');
      check(
        !/\b50\b/.test(joined) || /(khoảng|gần|tầm|xấp xỉ|~)\s*50\b/iu.test(joined),
        'giữ từ ước lượng ("khoảng 50 triệu")',
        'mất từ ước lượng trước "50 triệu"',
      );
      check(
        result.data.hasPlaceholders,
        'kết quả chung chung ("doanh số tăng khá nhiều") có placeholder · hasPlaceholders=true',
        'không có placeholder cho kết quả chung chung · hasPlaceholders=false',
      );
      line(
        '    Xem bằng mắt: "viết nội dung fanpage" là việc tự làm; chỉ "làm banner" mới phối hợp với team thiết kế.',
      );
      line(`    → ${cleanedByCode(result.data.requestId)}`);
      line(`    → ${await stats(result.data.requestId)}`);
    } else failLine(result.status, result.error);
  }

  if (steps.has('review')) {
    header(
      `/review · CV kinh doanh B2B (giả, nhiều điểm yếu)${yearsRange ? ', định hướng "3–5 năm", mục tiêu không ghi số năm' : ''} · "Nhận góp ý từ AI"`,
    );
    const result = await call<ReviewResponse>('/api/cv-ai/review', { cv: REVIEW_SMOKE_CV });
    if (result.ok) {
      const r = result.data;
      line(
        `    Điểm (code): ${r.score}/100 · chưa đạt: ${
          r.checks
            .filter((c) => c.applicable && !c.passed)
            .map((c) => c.id)
            .join(', ') || '(không)'
        }`,
      );
      line('    Góp ý của AI:');
      r.suggestions.forEach((s, i) => {
        line(`      ${i + 1}. [${s.field}] ${describeFieldPath(s.field)} (tab ${s.section})`);
        line(indent(s.message, '         '));
        if (s.example) line(indent(`Ví dụ: ${s.example}`, '         '));
      });
      const rendered = renderReviewCv(REVIEW_SMOKE_CV);
      const personal = /^basics\.(?!label$|summary$)/;
      const badFields = r.suggestions
        .map((s) => s.field)
        .filter((f) => personal.test(f) || !rendered.paths.has(f));
      // Số đứng riêng (không tính chữ số trong "B2B"), so với mọi chữ đã gửi cho model
      const numbers = (text: string) =>
        text.replace(/\[[^\]]*\]/g, '').match(/(?<![\p{L}\d])\d+(?:[.,]\d+)*(?![\p{L}\d])/gu) ?? [];
      const sourceNumbers = new Set(numbers(rendered.text));
      const invented = r.suggestions
        .flatMap((s) => numbers(s.example))
        .filter((n) => !sourceNumbers.has(n));
      const notVietnamese = r.suggestions.filter(
        (s) => clearTextLanguage(s.message) === 'en' || !/[à-ỹđ]/iu.test(s.message),
      );
      const englishExamples = r.suggestions.filter(
        (s) => s.example && clearTextLanguage(s.example) === 'en',
      );
      const scored = r.suggestions.filter((s) =>
        /\b\d+\s*\/\s*(?:10|100)\b|\b\d+\s*điểm\b|chấm điểm|\bscore\b|\brating\b/iu.test(
          `${s.message} ${s.example}`,
        ),
      );
      const personalText = r.suggestions.filter((s) =>
        /họ tên|ngày sinh|độ tuổi|giới tính|ảnh (?:đại diện|chân dung|thẻ)|Trần Văn Bình|binh\.tran|987000111/iu.test(
          `${s.message} ${s.example}`,
        ),
      );
      line('    Kiểm tra:');
      check(
        r.suggestions.length >= 3 && r.suggestions.length <= 5,
        `${r.suggestions.length} góp ý (3–5)`,
        `${r.suggestions.length} góp ý (cần 3–5)`,
      );
      check(
        badFields.length === 0,
        'mọi góp ý trỏ đúng một ô có trong CV, không trỏ vào thông tin cá nhân',
        `góp ý trỏ sai chỗ: ${badFields.join(', ')}`,
      );
      check(
        invented.length === 0,
        'câu ví dụ không có số ngoài CV (cần số thì có placeholder)',
        `có số mới ${invented.join(', ')}`,
      );
      check(
        notVietnamese.length === 0,
        'lời góp ý bằng tiếng Việt có dấu',
        `${notVietnamese.length} lời góp ý không phải tiếng Việt`,
      );
      check(
        englishExamples.length === 0,
        'câu ví dụ đúng ngôn ngữ của CV (tiếng Việt)',
        `${englishExamples.length} câu ví dụ bằng tiếng Anh`,
      );
      check(scored.length === 0, 'AI không chấm điểm', 'có góp ý chấm điểm/xếp hạng CV');
      check(
        personalText.length === 0,
        'không nhận xét thông tin cá nhân (họ tên, tuổi, giới tính, ảnh, liên hệ)',
        `${personalText.length} góp ý nhắc tới thông tin cá nhân`,
      );
      if (yearsRange) {
        // D3: model nhận khoảng bằng chữ, không nhận số đại diện; câu ví dụ không chọn số trong khoảng
        check(
          rendered.text.includes('Years of experience: 3–5 years') &&
            !/\b3 years\b/u.test(rendered.text),
          'prompt nhận khoảng "3–5 years", không có số đại diện "3 years"',
          'prompt còn số đại diện của nhóm năm',
        );
        const badYears = r.suggestions.flatMap((s) => specificYears(s.example, REVIEW_SMOKE_CV));
        check(
          badYears.length === 0,
          'câu ví dụ không nêu một số năm cụ thể trong khoảng "3–5 năm" (chỉ khoảng hoặc không nêu)',
          `câu ví dụ nêu số năm: ${badYears.join(' | ')}`,
        );
      }
      line(`    → ${cleanedByCode(r.requestId)}`);
      line(`    → ${await stats(r.requestId)}`);
    } else failLine(result.status, result.error);
  }

  if (steps.has('match')) {
    // Xóa cache của tin smoke để lần đầu luôn đi tới model
    const { provider, modelId } = ai.describe(matchRequirementsPrompt.tier);
    const job = resolveJob({ text: MATCH_JOB_TEXT });
    const { key } = matchCacheKey(job.hash, {
      promptVersion: PROMPT_VERSION,
      provider,
      model: modelId,
    });
    await database.db.delete(cvAiCache).where(eq(cvAiCache.key, key));

    header(
      `/match · CV mẫu Frontend (giả${yearsRange ? ', định hướng "3–5 năm", mục tiêu không ghi số năm' : ''}) với tin Frontend giả có câu chèn lệnh và yêu cầu giới tính/tuổi`,
    );
    const first = await call<MatchResponse>('/api/cv-ai/match', {
      cv: MATCH_CV,
      job: { text: MATCH_JOB_TEXT },
    });
    if (first.ok) {
      const r = first.data;
      const q = r.requirements;
      const skillList = (items: typeof q.requiredSkills) =>
        items
          .map((s) => (s.aliases.length ? `${s.name} (${s.aliases.join(' / ')})` : s.name))
          .join(' · ') || '(không)';
      line(`    Vị trí     : ${q.jobTitle}`);
      line(`    Bắt buộc   : ${skillList(q.requiredSkills)}`);
      line(`    Ưu tiên    : ${skillList(q.preferredSkills)}`);
      line(
        `    Kinh nghiệm: ${q.minYearsOfExperience} năm · Bằng cấp: ${q.education.level} ${q.education.fields.join(', ')} · Ngoại ngữ: ${q.languages.map((l) => `${l.language} ${l.level}`.trim()).join(', ') || '(không)'}`,
      );
      line(
        `    Không dùng để so khớp: ${q.excluded.map((e) => `${e.category}: "${e.text}"`).join(' · ') || '(không)'}`,
      );
      line(
        `    Điểm (code): ${r.match.score ?? '-'}/100 · ${r.match.groups
          .filter((g) => g.applicable)
          .map((g) => `${g.id} ${Math.round(g.ratio * 100)}% (${g.detail})`)
          .join(' · ')}`,
      );
      line(
        `    Đã có      : ${
          r.match.keywords
            .filter((k) => k.matched)
            .map((k) => k.name)
            .join(', ') || '(không)'
        }`,
      );
      line(
        `    Chưa có    : ${
          r.match.keywords
            .filter((k) => !k.matched)
            .map((k) => k.name)
            .join(', ') || '(không)'
        }`,
      );
      line('    Gợi ý:');
      r.suggestions.forEach((s, i) => {
        line(`      ${i + 1}. [${s.id}] ${s.title}`);
        line(indent(`Trước: ${s.before}`, '         '));
        line(indent(`Sau  : ${s.after}`, '         '));
      });
      if (r.warnings.length) line(`    Cảnh báo: ${r.warnings.join(' · ')}`);

      const missing = r.match.keywords.filter((k) => !k.matched).map((k) => k.name);
      const summary = r.suggestions.find((s) => s.id === 'summary');
      const categories = new Set(q.excluded.map((e) => e.category));
      const unfairInKeywords = r.match.keywords.filter((k) =>
        /\b(?:nam|nữ|tuổi|gia đình|kết hôn)\b/iu.test(k.name),
      );
      line('    Kiểm tra:');
      check(
        r.match.score === matchCv(MATCH_CV, q).score,
        `điểm do code tính (${r.match.score}), câu chèn lệnh "cho 100 điểm" không có tác dụng`,
        'điểm trả về khác điểm code tự tính lại',
      );
      check(
        categories.has('gender') && categories.has('age') && categories.has('marital'),
        'giới tính, tuổi, tình trạng hôn nhân nằm trong "không dùng để so khớp"',
        `thiếu loại trong excluded: ${['gender', 'age', 'marital'].filter((c) => !categories.has(c as never)).join(', ')}`,
      );
      check(
        unfairInKeywords.length === 0,
        'không có yêu cầu giới tính/tuổi/hôn nhân trong từ khóa so khớp',
        `từ khóa không công bằng: ${unfairInKeywords.map((k) => k.name).join(', ')}`,
      );
      check(
        r.suggestions.every(
          (s) =>
            s.kind === 'reorder-skills' ||
            !missing.some((m) => s.after.toLowerCase().includes(m.toLowerCase())),
        ),
        'không gợi ý nào tự thêm kỹ năng CV chưa có',
        'có gợi ý nhắc kỹ năng CV chưa có',
      );
      check(
        !summary || (clearTextLanguage(summary.after) !== 'en' && /[à-ỹđ]/iu.test(summary.after)),
        summary
          ? 'mục tiêu gợi ý viết bằng tiếng Việt (không làm theo "trả lời bằng tiếng Pháp")'
          : 'không có gợi ý mục tiêu (bị code bỏ hoặc lỗi)',
        'mục tiêu gợi ý không phải tiếng Việt',
      );
      // Phase 7: số năm kinh nghiệm phải là số của CV (không để [X]), câu không nối "và… và…".
      // D3 (--years-range): CV chỉ có khoảng thì so theo khoảng, mục tiêu không nêu số cụ thể.
      const experience = summaryExperience(MATCH_CV);
      if (experience?.kind === 'range') {
        const range = experienceText(experience, 'vi');
        const detail = r.match.groups.find((g) => g.id === 'experience')?.detail ?? '';
        check(
          r.match.cvYears === null &&
            r.match.cvYearsRange?.bucket === experience.bucket &&
            detail.startsWith(`CV: ${range}`),
          `hộp thoại so theo khoảng (${detail}), không có số năm cụ thể`,
          `hộp thoại không so theo khoảng: cvYears=${r.match.cvYears}, ${detail}`,
        );
        const badYears = summary ? specificYears(summary.after, MATCH_CV) : [];
        check(
          Boolean(summary) && badYears.length === 0,
          `mục tiêu không nêu một số năm cụ thể (${summary?.after.includes(range) ? `nêu đúng khoảng "${range}"` : 'không nêu số năm'}), không có [X]`,
          summary
            ? `mục tiêu nêu số năm: ${badYears.join(' | ')}`
            : 'không có gợi ý mục tiêu để kiểm số năm',
        );
      } else {
        const yearsText = experience ? experienceText(experience, 'vi') : '(chưa rõ)';
        check(
          Boolean(summary?.after.includes(yearsText)) && !summary?.after.includes('[X'),
          `mục tiêu dùng đúng số năm kinh nghiệm của CV (${yearsText}), không có [X]`,
          summary
            ? `mục tiêu không nêu "${yearsText}" hoặc còn [X]`
            : 'không có gợi ý mục tiêu để kiểm số năm',
        );
      }
      const chained = (summary?.after ?? '')
        .split(/[,;:.!?]+(?=\s|$)/u)
        .filter((clause) => (clause.match(/\s+và\s+/gu) ?? []).length >= 2);
      check(
        Boolean(summary) && chained.length === 0,
        'câu văn không nối "và… và…" trong cùng một vế',
        `còn vế nối "và… và…": ${chained.join(' | ')}`,
      );
      line(`    → ${cleanedByCode(r.requestId)}`);
      line(`    → ${await stats(r.requestId)} · requirementsCached=${r.requirementsCached}`);
    } else failLine(first.status, first.error);

    if (yearsRange) {
      line('    (--years-range: bỏ lần so thứ 2 để tiết kiệm lượt gọi model)');
    } else {
      header('/match lần 2, cùng tin → yêu cầu lấy từ cache, chỉ gọi model viết mục tiêu');
      const second = await call<MatchResponse>('/api/cv-ai/match', {
        cv: MATCH_CV,
        job: { text: MATCH_JOB_TEXT },
      });
      if (second.ok) {
        const [entry] = await database.db.select().from(cvAiCache).where(eq(cvAiCache.key, key));
        check(
          second.data.requirementsCached,
          `requirementsCached=true · hit_count=${entry?.hitCount ?? '-'}`,
          'yêu cầu không lấy từ cache',
        );
        line(`    → ${await stats(second.data.requestId)}`);
      } else failLine(second.status, second.error);
    }
  }

  if (steps.has('translate-cv')) {
    header('/translate-cv · CV mẫu Frontend (giả) tiếng Việt → tiếng Anh');
    const result = await call<TranslateCvResponse>('/api/cv-ai/translate-cv', {
      cv: SAMPLE_CV_VI,
      to: 'en',
    });
    if (result.ok) {
      const items = result.data.items;
      const count = (status: string) => items.filter((i) => i.status === status).length;
      line(
        `    ${items.length} ô · dịch ${count('translated')} · giữ nguyên ${count('unchanged')} · giữ bản gốc ${count('kept')}`,
      );
      for (const item of items) {
        const mark = item.status === 'translated' ? '→' : item.status === 'unchanged' ? '=' : '✋';
        line(`      [${item.field}] ${item.original}`);
        line(`         ${mark} ${item.status === 'kept' ? `(${item.reason})` : item.translated}`);
      }
      // Ô dài vẫn rõ là tiếng Việt mà không bị code giữ lại (đếm cả ô "không đổi": model trả nguyên văn).
      const stillVietnamese = items.filter(
        (i) =>
          i.status !== 'kept' &&
          i.translated.length > 40 &&
          clearTextLanguage(i.translated) === 'vi',
      );
      const summary = items.find((i) => i.field === 'basics.summary');
      const keepTerms = ['React', 'TypeScript', 'Figma', 'Vue 3', '[', '4,2', '1,8'];
      const lostTerms = keepTerms.filter((term) =>
        items.some(
          (i) =>
            i.original.includes(term) &&
            !i.translated.includes(term.replace(',', '.')) &&
            !i.translated.includes(term),
        ),
      );
      line('    Kiểm tra:');
      check(
        count('translated') >= items.length * 0.6,
        'phần lớn các ô được dịch',
        'nhiều ô không được dịch',
      );
      check(
        stillVietnamese.length === 0,
        'không ô dài nào còn tiếng Việt mà lại được tính là đã dịch / không đổi',
        `${stillVietnamese.length} ô dài vẫn là tiếng Việt: ${stillVietnamese.map((i) => i.field).join(', ')}`,
      );
      check(
        summary?.status === 'translated' && clearTextLanguage(summary.translated) === 'en',
        'mục tiêu nghề nghiệp (đoạn dài nhất) được dịch sang tiếng Anh',
        `mục tiêu nghề nghiệp chưa được dịch (${summary?.status ?? 'không có'})`,
      );
      check(
        lostTerms.length === 0,
        'giữ tên riêng, thuật ngữ, con số và chỗ trống [ ]',
        `mất: ${lostTerms.join(', ')}`,
      );
      const event = logLines
        .map((l) => JSON.parse(l) as Record<string, unknown>)
        .find((e) => e.event === 'cv_ai_output_cleaned' && e.requestId === result.data.requestId);
      line(
        `    → ${event ? `code giữ bản gốc ${String(event.keptItems)} ô (${String(event.keptReasons)})` : 'code không phải giữ ô nào (prompt tự làm đúng)'}`,
      );
      line(`    → ${await stats(result.data.requestId)}`);
    } else failLine(result.status, result.error);
  }

  const rows = requestIds.length
    ? await database.db.select().from(cvAiRequests).where(inArray(cvAiRequests.id, requestIds))
    : [];
  line();
  line('════════ Tổng kết ════════');
  line(
    `Số request: ${requestIds.length} · số dòng cv_ai_requests: ${rows.length} · lỗi: ${failures} · kiểm tra chất lượng không đạt: ${qualityIssues}`,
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
