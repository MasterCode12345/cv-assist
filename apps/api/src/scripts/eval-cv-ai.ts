/**
 * npm run eval:cv-ai [-- --only=vi-2cot-marketing,en-sales] [--dir=/duong/dan/ngoai/repo]
 *
 * Đo độ chính xác của /parse: gửi từng CV GIẢ trong fixtures/cv-samples qua đúng endpoint
 * /api/cv-ai/parse (model THẬT theo .env) rồi so từng trường với đáp án `<tên>.expected.json`.
 * Mỗi file = 1 lượt gọi model (8 file = 8 lượt). Key miễn phí chỉ có khoảng 20 lượt/ngày cho mỗi
 * model: dùng --only để chạy lại đúng file cần xem. Cần: key trong .env, `npm run db:up`,
 * `npm run db:migrate`. Mặc định CHỈ dùng file trong fixtures (dữ liệu giả).
 *
 * --dir: chạy trên bộ CV khác cùng định dạng (`<tên>.expected.json` + file CV). Chỉ dùng cho bước
 * go-live: CV thật ĐÃ ẨN DANH, có đồng ý của chủ CV, với key TRẢ PHÍ (docs/cv-assist/GO-LIVE.md).
 * Thư mục phải nằm NGOÀI repo để không lỡ commit; script từ chối thư mục trong repo.
 * Kết quả in ra terminal có giá trị từng trường: không dán ra kênh chung.
 *
 * Cách chấm:
 * - email, SĐT, ngày sinh, ngày bắt đầu/kết thúc, ngôn ngữ: phải khớp đúng.
 * - họ tên: khớp đúng (sau chuẩn hóa khoảng trắng).
 * - chức danh, địa chỉ, mục tiêu, vị trí, bằng cấp: điểm F1 theo từ ≥ 0,8.
 * - kỹ năng, sở thích, chứng chỉ: F1 theo tập tên ≥ 0,8.
 * - kinh nghiệm/học vấn: ghép theo tên công ty/trường rồi chấm từng trường con.
 * - Trường bị giữ lại (chờ người dùng tick "Vẫn dùng") được chấm theo giá trị gợi ý, có ghi chú.
 * - Trường đáp án đánh dấu "chưa chắc" (ảnh chụp…) phải có cờ ở màn xem lại.
 * - mustNotContain: các chuỗi không được xuất hiện trong CV đưa vào trình soạn.
 */
import { readFileSync, readdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ParseResponseSchema, type ErrorResponse, type ParseResponse } from '@cv-assist/cv-schema';
import { inArray } from 'drizzle-orm';
import { createApp } from '../app.js';
import { createContainer } from '../container.js';
import { cvAiRequests } from '../db/schema.js';
import { createLogger } from '../lib/logger.js';
import { loadScriptEnv } from './script-env.js';

interface Expected {
  file: string;
  detectedLanguage: 'vi' | 'en';
  basics: {
    name: string;
    label: string;
    email: string;
    phone: string;
    address: string;
    dateOfBirth: string;
    summary: string;
  };
  work: Array<{
    name: string;
    position: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    highlights: number;
  }>;
  education: Array<{ institution: string; degree: string; startDate: string; endDate: string }>;
  skills: string[];
  languages: Array<{ language: string; certificate: string }>;
  certificates: string[];
  interests: string[];
  uncertain: string[];
  mustNotContain: string[];
}

const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const dirArg = process.argv.find((a) => a.startsWith('--dir='))?.slice('--dir='.length);
/** Thư mục --dir ngoài repo (npm -w chạy trong apps/api nên tính đường dẫn từ INIT_CWD). */
function externalDir(dir: string): URL {
  const abs = resolve(process.env.INIT_CWD ?? process.cwd(), dir);
  const rel = relative(REPO_ROOT, abs);
  if (rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !/^[A-Za-z]:/.test(rel))) {
    console.error('--dir phải nằm NGOÀI repo cv-assist (để không lỡ commit CV thật).');
    process.exit(1);
  }
  return pathToFileURL(abs.endsWith(sep) ? abs : abs + sep);
}
const FIXTURES = dirArg
  ? externalDir(dirArg)
  : new URL('../../../../fixtures/cv-samples/', import.meta.url);
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
};

// ---- So khớp ---------------------------------------------------------------------------------
const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
const tokens = (value: string) =>
  value
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}@.+]+/u)
    .map((t) => t.replace(/^[.]+|[.]+$/g, ''))
    .filter(Boolean);

/** F1 theo từ (đếm cả từ lặp). Hai chuỗi rỗng = 1. */
function tokenF1(expected: string, actual: string): number {
  const a = tokens(expected);
  const b = tokens(actual);
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const t of a) counts.set(t, (counts.get(t) ?? 0) + 1);
  let common = 0;
  for (const t of b) {
    const n = counts.get(t) ?? 0;
    if (n > 0) {
      common++;
      counts.set(t, n - 1);
    }
  }
  if (common === 0) return 0;
  const precision = common / b.length;
  const recall = common / a.length;
  return (2 * precision * recall) / (precision + recall);
}

/**
 * F1 theo danh sách tên (bỏ dấu, không phân biệt hoa thường). Hai mục được coi là một khi mục này
 * chứa mục kia hoặc F1 theo từ ≥ 0,8: model chép nguyên "Phần mềm MISA SME" từ file vẫn khớp
 * đáp án "MISA SME" (chép đúng file là đúng, không bịa).
 */
function listF1(expected: readonly string[], actual: readonly string[]): number {
  const a = [...new Set(expected.map((v) => fold(v).trim()))];
  const b = [...new Set(actual.map((v) => fold(v).trim()))];
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const alike = (x: string, y: string) => x.includes(y) || y.includes(x) || tokenF1(x, y) >= 0.8;
  const recall = a.filter((x) => b.some((y) => alike(x, y))).length / a.length;
  const precision = b.filter((y) => a.some((x) => alike(x, y))).length / b.length;
  return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
}

const same = (a: string, b: string) =>
  a.normalize('NFC').replace(/\s+/g, ' ').trim() === b.normalize('NFC').replace(/\s+/g, ' ').trim();

// ---- Chấm một kết quả -------------------------------------------------------------------------
interface FieldResult {
  field: string;
  ok: boolean;
  expected: string;
  actual: string;
  note?: string;
}

function grade(expected: Expected, result: ParseResponse): FieldResult[] {
  const { cv } = result;
  const out: FieldResult[] = [];
  const withheld = new Map(
    result.uncertainFields.filter((u) => !u.applied).map((u) => [u.field, u.value]),
  );
  const flagged = new Set([
    ...result.uncertainFields.map((u) => u.field),
    ...result.warnings.flatMap((w) => (w.field ? [w.field] : [])),
  ]);
  /** Giá trị trong CV; nếu trống mà có giá trị bị giữ lại thì chấm theo giá trị đó. */
  const valueOf = (path: string, inCv: string) => {
    if (inCv) return { value: inCv, note: undefined };
    const held = withheld.get(path);
    return held !== undefined
      ? { value: held, note: 'bị giữ lại, chờ tick "Vẫn dùng"' }
      : { value: '', note: undefined };
  };
  const push = (field: string, ok: boolean, exp: string, act: string, note?: string) =>
    out.push({ field, ok, expected: exp, actual: act, ...(note ? { note } : {}) });

  push(
    'detectedLanguage',
    result.detectedLanguage === expected.detectedLanguage,
    expected.detectedLanguage,
    result.detectedLanguage,
  );

  const b = expected.basics;
  const basics: Array<[string, string, string, 'exact' | 'f1']> = [
    ['basics.name', b.name, cv.basics.name, 'exact'],
    ['basics.label', b.label, cv.basics.label, 'f1'],
    ['basics.email', b.email, cv.basics.email, 'exact'],
    ['basics.phone', b.phone, cv.basics.phone, 'exact'],
    ['basics.location.address', b.address, cv.basics.location.address, 'f1'],
    ['basics.dateOfBirth', b.dateOfBirth, cv.basics.dateOfBirth, 'exact'],
    ['basics.summary', b.summary, cv.basics.summary, 'f1'],
  ];
  for (const [path, exp, inCv, mode] of basics) {
    const { value, note: heldNote } = valueOf(path, inCv);
    let note = heldNote;
    // Schema tách "Địa chỉ" và "Tỉnh/Thành phố" (bản xem trước ghép lại): so cả hai cách
    if (path === 'basics.location.address' && cv.basics.location.city) {
      const joined = [value, cv.basics.location.city].filter(Boolean).join(', ');
      note = [note, `tỉnh/thành phố: ${cv.basics.location.city}`].filter(Boolean).join(' · ');
      if (tokenF1(exp, joined) > tokenF1(exp, value)) {
        const ok = tokenF1(exp, joined) >= 0.8;
        push(path, ok, exp, joined, [note, `F1 ${tokenF1(exp, joined).toFixed(2)}`].join(' · '));
        continue;
      }
    }
    const ok =
      mode === 'exact'
        ? same(
            path === 'basics.email' ? exp.toLowerCase() : exp,
            path === 'basics.email' ? value.toLowerCase() : value,
          )
        : tokenF1(exp, value) >= 0.8;
    const score = mode === 'f1' && exp ? ` (F1 ${tokenF1(exp, value).toFixed(2)})` : '';
    push(path, ok, exp, value, [note, score.trim()].filter(Boolean).join(' · ') || undefined);
  }
  for (const path of expected.uncertain) {
    push(
      `cờ "chưa chắc": ${path}`,
      flagged.has(path),
      'có cờ',
      flagged.has(path) ? 'có cờ' : 'không có',
    );
  }

  expected.work.forEach((w, i) => {
    const match = cv.work.find((x) => tokenF1(w.name, x.name) >= 0.8);
    const label = `work[${i}] ${w.name}`;
    if (!match) {
      push(
        `${label}: tìm thấy`,
        false,
        w.name,
        cv.work.map((x) => x.name).join(' | ') || '(không có)',
      );
      return;
    }
    push(
      `${label}: vị trí`,
      tokenF1(w.position, match.position) >= 0.8,
      w.position,
      match.position,
    );
    push(`${label}: bắt đầu`, match.startDate === w.startDate, w.startDate, match.startDate);
    push(
      `${label}: kết thúc`,
      w.isCurrent ? match.isCurrent : match.endDate === w.endDate && !match.isCurrent,
      w.isCurrent ? 'hiện tại' : w.endDate,
      match.isCurrent ? 'hiện tại' : match.endDate,
    );
    push(
      `${label}: số gạch đầu dòng`,
      match.highlights.length === w.highlights,
      String(w.highlights),
      String(match.highlights.length),
    );
  });
  if (cv.work.length !== expected.work.length) {
    push('work: số mục', false, String(expected.work.length), String(cv.work.length));
  }

  expected.education.forEach((e, i) => {
    const match = cv.education.find((x) => tokenF1(e.institution, x.institution) >= 0.8);
    const label = `education[${i}] ${e.institution}`;
    if (!match) {
      push(
        `${label}: tìm thấy`,
        false,
        e.institution,
        cv.education.map((x) => x.institution).join(' | ') || '(không có)',
      );
      return;
    }
    const degree = [match.studyType, match.area].filter(Boolean).join(' ');
    push(`${label}: bằng cấp`, tokenF1(e.degree, degree) >= 0.8, e.degree, degree);
    push(`${label}: bắt đầu`, match.startDate === e.startDate, e.startDate, match.startDate);
    push(`${label}: kết thúc`, match.endDate === e.endDate, e.endDate, match.endDate);
  });

  const lists: Array<[string, string[], string[]]> = [
    ['skills', expected.skills, cv.skills.map((s) => s.name)],
    ['certificates', expected.certificates, cv.certificates.map((c) => c.name)],
    ['interests', expected.interests, cv.interests.map((i) => i.name)],
  ];
  for (const [name, exp, act] of lists) {
    const score = listF1(exp, act);
    push(name, score >= 0.8, exp.join(', '), act.join(', '), `F1 ${score.toFixed(2)}`);
  }
  expected.languages.forEach((l) => {
    const match = cv.languages.find((x) => tokenF1(l.language, x.language) >= 0.8);
    push(
      `languages: ${l.language}`,
      Boolean(match) && tokenF1(l.certificate, match!.certificate) >= 0.8,
      [l.language, l.certificate].filter(Boolean).join(' · '),
      match ? [match.language, match.certificate].filter(Boolean).join(' · ') : '(không có)',
    );
  });

  // Nối các chuỗi gốc (không dùng JSON.stringify: JSON đổi xuống dòng thành "\\n" nên không bắt được "ngắt dòng giữa câu")
  const strings: string[] = [];
  const collect = (value: unknown) => {
    if (typeof value === 'string') strings.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  collect(cv);
  const cvJson = strings.join('\u0000');
  for (const bad of expected.mustNotContain) {
    const escaped = bad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const found = /^[\p{L}\p{N}]/u.test(bad)
      ? new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(cvJson)
      : cvJson.includes(bad);
    const shown = /^[\p{L}\p{N}@.]+/u.test(bad)
      ? bad
      : `U+${bad.codePointAt(0)!.toString(16).toUpperCase()}`;
    push(`không có "${shown.replace(/\n/g, '⏎')}"`, !found, 'không có', found ? 'CÓ' : 'không có');
  }
  return out;
}

// ---- Chạy -------------------------------------------------------------------------------------
const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
const all = readdirSync(FIXTURES)
  .filter((f) => f.endsWith('.expected.json'))
  .map((f) => f.replace(/\.expected\.json$/, ''))
  .sort();
const names = onlyArg ? onlyArg.split(',').map((s) => s.trim()) : all;
const unknown = names.filter((n) => !all.includes(n));
if (unknown.length) {
  console.error(`Không có file: ${unknown.join(', ')}. Có: ${all.join(', ') || '(trống)'}`);
  process.exit(1);
}

const env = loadScriptEnv('eval:cv-ai');
const logger = createLogger({ write: () => undefined });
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
const userId = `eval-${Date.now()}`;

const line = (text = '') => console.log(text);
const clip = (text: string, max = 70) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text || '(trống)';
const perField = new Map<string, { ok: number; total: number }>();
const requestIds: string[] = [];
let calls = 0;
let failedCalls = 0;

line(
  `eval:cv-ai · provider ${env.CV_AI_PROVIDER} · model ${env.CV_AI_MODEL} · ${names.length} file (${names.length} lượt gọi model)${dirArg ? ' · bộ CV ngoài repo (--dir)' : ''}`,
);
try {
  for (const name of names) {
    const expected = JSON.parse(
      readFileSync(new URL(`${name}.expected.json`, FIXTURES), 'utf8'),
    ) as Expected;
    const bytes = readFileSync(new URL(expected.file, FIXTURES));
    const extension = expected.file.split('.').pop()!;
    const form = new FormData();
    form.set('consent', 'true');
    form.set(
      'file',
      new Blob([new Uint8Array(bytes)], { type: MIME[extension] ?? '' }),
      expected.file,
    );
    line();
    line(`■ ${expected.file}`);
    calls++;
    const started = Date.now();
    const res = await fetch(`${baseUrl}/api/cv-ai/parse`, {
      method: 'POST',
      headers: { 'x-api-key': env.CV_AI_SERVICE_API_KEY, 'x-user-id': userId },
      body: form,
    });
    const requestId = res.headers.get('x-cv-ai-request-id');
    if (requestId) requestIds.push(requestId);
    const body: unknown = await res.json();
    if (!res.ok) {
      failedCalls++;
      const { error } = body as ErrorResponse;
      line(`  ✘ HTTP ${res.status} ${error.code}: ${error.message}`);
      continue;
    }
    const result = ParseResponseSchema.parse(body);
    const results = grade(expected, result);
    const passed = results.filter((r) => r.ok).length;
    line(
      `  ${result.model}${result.fallbackFrom ? ` (chuyển từ ${result.fallbackFrom})` : ''} · ${Date.now() - started} ms · ${passed}/${results.length} trường đúng · cảnh báo: ${result.warnings.map((w) => w.code).join(', ') || 'không'}`,
    );
    for (const r of results) {
      const key = r.field.replace(/\[\d+\].*?:/, '[]:').replace(/^languages: .*/, 'languages');
      const stat = perField.get(key) ?? { ok: 0, total: 0 };
      stat.total++;
      if (r.ok) stat.ok++;
      perField.set(key, stat);
      if (r.ok && !r.note) continue;
      line(
        `  ${r.ok ? '✔' : '✘'} ${r.field}: ${r.ok ? clip(r.actual) : `mong đợi "${clip(r.expected, 50)}", nhận "${clip(r.actual, 50)}"`}${r.note ? ` [${r.note}]` : ''}`,
      );
    }
  }

  line();
  line('════════ Độ chính xác theo trường ════════');
  let ok = 0;
  let total = 0;
  for (const [field, stat] of [...perField.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    ok += stat.ok;
    total += stat.total;
    const pct = Math.round((stat.ok / stat.total) * 100);
    line(
      `  ${field.padEnd(44)} ${String(stat.ok).padStart(2)}/${String(stat.total).padEnd(2)} ${String(pct).padStart(3)}%`,
    );
  }
  line(`  ${'TỔNG'.padEnd(44)} ${ok}/${total} ${total ? Math.round((ok / total) * 100) : 0}%`);
  const rows = requestIds.length
    ? await database.db.select().from(cvAiRequests).where(inArray(cvAiRequests.id, requestIds))
    : [];
  const tokensIn = rows.reduce((sum, r) => sum + (r.inputTokens ?? 0), 0);
  const tokensOut = rows.reduce((sum, r) => sum + (r.outputTokens ?? 0), 0);
  const latency = rows.map((r) => r.latencyMs ?? 0);
  line(
    `Lượt gọi: ${calls} (lỗi ${failedCalls}) · token vào ${tokensIn} / ra ${tokensOut} · thời gian ${latency.length ? `${Math.min(...latency)}–${Math.max(...latency)} ms` : '-'}`,
  );
} finally {
  server.close();
  await database.close();
}
process.exit(failedCalls > 0 ? 1 : 0);
