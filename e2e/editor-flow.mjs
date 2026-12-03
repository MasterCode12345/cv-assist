// E2E trình duyệt: đi trọn luồng "AI hỗ trợ tạo CV" trên Chrome thật qua Chrome DevTools Protocol
// (không cần thư viện ngoài). Kiểm ở 1280px, 1000px và 390px; chụp ảnh từng bước.
//
// Cách chạy (xem README, mục "Kiểm tra trên trình duyệt (E2E)"):
//   1. CV_AI_PROVIDER=mock CV_AI_MODEL=mock-main CV_AI_MODEL_FAST=mock-fast npm run dev
//   2. npm run e2e
//
// Biến môi trường (không bắt buộc):
//   E2E_BASE_URL  địa chỉ web (mặc định http://localhost:${WEB_PORT ?? 3001})
//   CHROME_PATH   đường dẫn Chrome/Chromium (mặc định theo hệ điều hành)
//   E2E_OUTPUT    thư mục ảnh chụp (mặc định e2e/output, đã nằm trong .gitignore)
//
// Kịch bản dựa trên nội dung cố định của model giả (CV_AI_PROVIDER=mock). Nếu web đang dùng model
// thật, script dừng ngay sau request AI đầu tiên để không tốn thêm lượt.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(ROOT, 'fixtures', 'cv-samples');
const BASE = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.WEB_PORT ?? 3001}`;
const OUT = resolve(process.env.E2E_OUTPUT ?? join(ROOT, 'e2e', 'output'));
const CHROME =
  process.env.CHROME_PATH ??
  {
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  }[process.platform] ??
  'google-chrome';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Kiểm tra trước khi chạy -------------------------------------------------------------
let status;
try {
  const res = await fetch(`${BASE}/api/cv-ai/status`);
  status = await res.json();
  if (!status.aiEnabled) {
    console.error('AI đang tắt (CV_AI_ENABLED=false). Bật lại rồi chạy với CV_AI_PROVIDER=mock.');
    process.exit(2);
  }
} catch {
  console.error(`Không mở được ${BASE}. Chạy trước:`);
  console.error(
    '  CV_AI_PROVIDER=mock CV_AI_MODEL=mock-main CV_AI_MODEL_FAST=mock-fast npm run dev',
  );
  process.exit(2);
}
if (process.platform !== 'linux' && !existsSync(CHROME)) {
  console.error(`Không thấy Chrome ở "${CHROME}". Đặt CHROME_PATH trỏ tới Chrome hoặc Chromium.`);
  process.exit(2);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'cv-assist-e2e-'));

// ---- Mở Chrome headless, cổng debug do Chrome tự chọn (ghi vào DevToolsActivePort) ---------
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    // Bật lớp trợ năng: cảnh báo "Blocked aria-hidden…" của Chrome chỉ có khi lớp này chạy
    '--force-renderer-accessibility',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--window-size=1280,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let wsUrl;
for (let i = 0; i < 80 && !wsUrl; i++) {
  const file = join(profile, 'DevToolsActivePort');
  if (existsSync(file)) {
    const [port, path] = readFileSync(file, 'utf8').trim().split('\n');
    if (port && path) wsUrl = `ws://127.0.0.1:${port}${path}`;
  }
  if (!wsUrl) await sleep(250);
}
if (!wsUrl) {
  console.error('Chrome không mở được cổng debug.');
  chrome.kill();
  process.exit(2);
}

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve: done, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else done(msg.result);
  } else listeners.forEach((l) => l(msg));
});
const send = (method, params = {}, sessionId) =>
  new Promise((done, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve: done, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const s = (method, params) => send(method, params, sessionId);
await s('Page.enable');
await s('Runtime.enable');
await s('Network.enable');
await s('Log.enable');
await s('DOM.enable');
await s('Accessibility.enable');
// Lưới an toàn cho cảnh báo "Blocked aria-hidden…": báo ngay khi aria-hidden="true" được gắn lên
// tổ tiên của phần tử đang giữ focus, hoặc focus đi vào vùng aria-hidden (đúng điều kiện Chrome cảnh báo)
await s('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => {
    const report = (el) => {
      const f = document.activeElement;
      if (!f || f === document.body || !el.contains(f)) return;
      const name = (f.getAttribute('aria-label') || f.textContent || '').trim().slice(0, 40);
      console.warn('Blocked aria-hidden on an element because its descendant retained focus: ' + f.tagName + ' "' + name + '" trong ' + el.tagName + '.' + String(el.className).slice(0, 40));
    };
    new MutationObserver((records) => {
      for (const r of records) if (r.target.getAttribute('aria-hidden') === 'true') report(r.target);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['aria-hidden'] });
    document.addEventListener('focusin', (e) => {
      const hidden = e.target.closest && e.target.closest('[aria-hidden="true"]');
      if (hidden) report(hidden);
    }, true);
  })()`,
});

const consoleErrors = [];
/** Cảnh báo của trình duyệt (kể cả "Blocked aria-hidden…" do Chrome tự in, không qua console.warn). */
const consoleWarnings = [];
let dialogAccept = true;
const dialogs = [];
let realModel = null;
listeners.push((msg) => {
  if (msg.sessionId !== sessionId) return;
  if (msg.method === 'Runtime.exceptionThrown') {
    const details = msg.params.exceptionDetails;
    consoleErrors.push(details.exception?.description ?? details.text);
  }
  if (
    msg.method === 'Runtime.consoleAPICalled' &&
    (msg.params.type === 'error' || msg.params.type === 'warning')
  ) {
    const line = msg.params.args
      .map((a) => a.value ?? a.description ?? '')
      .join(' ')
      .slice(0, 300);
    (msg.params.type === 'error' ? consoleErrors : consoleWarnings).push(line);
  }
  if (msg.method === 'Log.entryAdded') {
    const { level, text: logText, url } = msg.params.entry;
    // Lỗi mạng (4xx của các bước cố ý gửi file sai) đã được kiểm tra riêng ở từng bước
    if (msg.params.entry.source === 'network') return;
    if (level === 'warning')
      consoleWarnings.push(`${logText}${url ? ` (${url})` : ''}`.slice(0, 300));
    if (level === 'error') consoleErrors.push(logText.slice(0, 300));
  }
  if (msg.method === 'Page.javascriptDialogOpening') {
    dialogs.push(msg.params.message);
    void s('Page.handleJavaScriptDialog', { accept: dialogAccept });
  }
  // Chặn chạy nhầm với model thật: header x-cv-ai-model của response AI phải là model giả
  if (msg.method === 'Network.responseReceived') {
    const { url, headers } = msg.params.response;
    const model = headers['x-cv-ai-model'] ?? headers['X-Cv-Ai-Model'];
    if (url.includes('/api/cv-ai/') && model && !model.startsWith('mock')) realModel = model;
  }
});

let failures = 0;
const ok = (label) => console.log(`  ✔ ${label}`);
const fail = (label) => {
  failures++;
  console.log(`  ✘ ${label}`);
};
const check = (cond, label) => (cond ? ok(label) : fail(label));
function assertMockModel() {
  if (realModel) {
    throw new Error(
      `Web đang dùng model thật (${realModel}). Chạy lại dev với CV_AI_PROVIDER=mock để không tốn lượt.`,
    );
  }
}
const step = (label) => {
  assertMockModel();
  console.log(`\n▶ ${label}`);
};

async function evaluate(expression) {
  const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails)
    throw new Error(`${r.exceptionDetails.text}: ${expression.slice(0, 120)}`);
  return r.result.value;
}
async function waitFor(expression, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    assertMockModel();
    if (await evaluate(`Boolean(${expression})`).catch(() => false)) return true;
    await sleep(150);
  }
  throw new Error(`Hết giờ chờ: ${label}`);
}

/** Phần tử đang hiện trên màn hình có chữ khớp (chứa, hoặc đúng bằng khi exact). */
const visibleByText = (selector, text, exact = false) =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null && (${exact} ? e.textContent.trim() === ${JSON.stringify(text)} : e.textContent.includes(${JSON.stringify(text)})))`;
/** Ô nhập gắn với nhãn đang hiện. */
const fieldByLabel = (label) =>
  `(() => { const l = [...document.querySelectorAll('label')].find((x) => x.offsetParent !== null && x.textContent.trim() === ${JSON.stringify(label)}); return l && document.getElementById(l.htmlFor); })()`;
const PREVIEW = `document.querySelector('aside[aria-label="Xem trước trực tiếp"]')`;
const SKILL_CHIPS = `document.querySelector('section[aria-label="Kỹ năng AI gợi ý"]')`;
/** Nút Hoàn tác của thanh "Đã dùng gợi ý của AI" (không phải nút trong toast). */
const APPLIED_BAR_UNDO = `[...document.querySelectorAll('[data-ai-applied] button')].find((b) => b.offsetParent !== null && b.textContent.trim() === 'Hoàn tác')`;
const PRINT_PREVIEW = `document.querySelector('[data-print-preview]')`;
const PARSE_INPUT = `document.querySelector('[data-parse-file-input]')`;
const PARSE_DIALOG = `document.querySelector('[data-parse-step]')`;

/** Bấm bằng sự kiện chuột thật (Radix cần pointer events). */
async function click(expression, label) {
  const box = await evaluate(
    `(() => { const el = ${expression}; if (!el) return null; el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  );
  if (!box) throw new Error(`Không thấy: ${label}`);
  await sleep(80);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await s('Input.dispatchMouseEvent', {
      type,
      x: box.x,
      y: box.y,
      button: 'left',
      clickCount: 1,
    });
  }
  await sleep(120);
}
/** Chờ một phần tử đứng yên (hộp thoại căn giữa dịch chuyển khi nội dung vừa hiện ra). */
async function settle(expression, timeout = 3000) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < timeout) {
    const rect = await evaluate(
      `(() => { const r = (${expression})?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(Math.round).join(',') : ''; })()`,
    );
    if (rect && rect === last) return;
    last = rect;
    await sleep(150);
  }
}
/** Nhấn một phím (ví dụ Escape) như bàn phím thật. */
async function press(key) {
  for (const type of ['keyDown', 'keyUp']) {
    await s('Input.dispatchKeyEvent', {
      type,
      key,
      code: key,
      windowsVirtualKeyCode: key === 'Escape' ? 27 : 0,
    });
  }
  await sleep(200);
}
async function type(expression, text, label) {
  await click(expression, label);
  await s('Input.insertText', { text });
  await sleep(80);
}
/** Thay toàn bộ nội dung ô bằng chữ mới (chọn hết rồi gõ đè). */
async function replaceText(expression, text, label) {
  await click(expression, label);
  await evaluate(`(${expression}).select()`);
  await s('Input.insertText', { text });
  await sleep(80);
}
async function selectOption(triggerExpr, optionText, label) {
  await click(triggerExpr, `${label} (mở)`);
  await waitFor(visibleByText('[role="option"]', optionText, true), `${label}: ${optionText}`);
  await click(visibleByText('[role="option"]', optionText, true), `${label}: ${optionText}`);
}
async function shot(name, clip) {
  const { data } = await s('Page.captureScreenshot', {
    format: 'png',
    ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
  });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}
async function viewport(width, height, mobile = false) {
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
}
async function navigate(url) {
  await s('Page.navigate', { url });
  await sleep(300);
  await waitFor(`document.readyState === 'complete'`, `tải ${url}`, 30000);
  await sleep(400);
}
/** Chọn file cho <input type="file"> như người dùng (sự kiện change thật). */
async function setFile(inputExpr, path) {
  const { result } = await s('Runtime.evaluate', { expression: inputExpr });
  if (!result.objectId) throw new Error(`Không thấy ô chọn file: ${inputExpr}`);
  await s('DOM.setFileInputFiles', { files: [path], objectId: result.objectId });
  await sleep(250);
}
const value = (expr) => evaluate(`(${expr})?.value ?? null`);
const text = (expr) => evaluate(`(${expr})?.textContent ?? ''`);

console.log(`E2E cv-assist · ${BASE} · ảnh chụp: ${OUT}`);
try {
  await viewport(1280, 900);

  step('1. AI hỗ trợ tạo CV → chọn định hướng → Tiếp tục với AI');
  await navigate(`${BASE}/tao-cv/ai`);
  await selectOption(`document.getElementById('industry')`, 'Kế toán – Kiểm toán', 'Ngành nghề');
  await selectOption(`document.getElementById('specialization')`, 'Kế toán tổng hợp', 'Chuyên môn');
  await selectOption(`document.getElementById('years')`, '3–5 năm', 'Năm kinh nghiệm');
  await click(visibleByText('button', 'Tiếp tục với AI'), 'Tiếp tục với AI');
  await waitFor(
    `/\\/tao-cv\\/soan\\/[0-9a-f-]{36}/.test(location.pathname)`,
    'mở trình soạn với bản nháp mới',
    20000,
  );
  const draftUrl = await evaluate('location.pathname');
  check(
    await evaluate(`location.search.includes('goi-y=1')`),
    `đã tạo bản nháp ${draftUrl} và mở bước gợi ý`,
  );

  step('2. Bước gợi ý của AI (/draft): chọn chức danh, mục tiêu, kỹ năng, chứng chỉ');
  await waitFor(visibleByText('legend', 'Mục tiêu nghề nghiệp (chọn 1)'), 'gợi ý /draft', 20000);
  await shot('01-draft-suggestions');
  const suggestionsText = await text(
    `${visibleByText('legend', 'Mục tiêu nghề nghiệp (chọn 1)')}.closest('section')`,
  );
  check(!suggestionsText.includes('Cử nhân'), 'không có phương án tự thêm bằng cấp ("Cử nhân…")');
  check(
    suggestionsText.includes('Giải quyết vấn đề') &&
      !suggestionsText.includes('Kỹ năng giải quyết'),
    'kỹ năng không lặp tiền tố ("Giải quyết vấn đề")',
  );
  const certLabels = `[...document.querySelectorAll('fieldset')][3].querySelectorAll('label')`;
  check(
    (
      await evaluate(
        `[...${certLabels}].find((l) => l.textContent.includes('IELTS'))?.textContent ?? ''`,
      )
    ).includes('→ mục Ngoại ngữ'),
    'IELTS có ghi chú "→ mục Ngoại ngữ"',
  );
  const chosenTitle = await evaluate(
    `[...document.querySelectorAll('fieldset')][0].querySelector('button').textContent.trim()`,
  );
  await click(
    `[...document.querySelectorAll('fieldset')][0].querySelector('button')`,
    'chức danh 1',
  );
  await click(
    `[...document.querySelectorAll('fieldset')][1].querySelector('button')`,
    'mục tiêu 1',
  );
  await click(
    `[...document.querySelectorAll('fieldset')][2].querySelectorAll('button')[0]`,
    'kỹ năng 1',
  );
  await click(
    `[...document.querySelectorAll('fieldset')][2].querySelectorAll('button')[1]`,
    'kỹ năng 2',
  );
  for (const cert of ['MOS', 'IELTS']) {
    await click(
      `[...${certLabels}].find((l) => l.textContent.includes(${JSON.stringify(cert)})).querySelector('[role="checkbox"]')`,
      `chứng chỉ ${cert}`,
    );
  }
  await click(visibleByText('button', 'Áp dụng lựa chọn'), 'Áp dụng lựa chọn');
  await sleep(400);
  check(
    (await value(fieldByLabel('Chức danh'))) === chosenTitle,
    `chức danh được điền: "${chosenTitle}"`,
  );
  const summaryAfterDraft = await value(fieldByLabel('Mục tiêu nghề nghiệp'));
  check(Boolean(summaryAfterDraft), 'mục tiêu nghề nghiệp được điền từ phương án đã chọn');
  check(!(await evaluate(`location.search.includes('goi-y')`)), 'đã bỏ ?goi-y=1 khỏi URL');
  check(
    !(await evaluate(`Boolean(${visibleByText('legend', 'Mục tiêu nghề nghiệp (chọn 1)')})`)),
    'bước gợi ý đã đóng',
  );
  const previewAfterDraft = await text(PREVIEW);
  check(
    previewAfterDraft.includes('Tiếng Anh (IELTS)'),
    'IELTS được điền vào mục Ngoại ngữ ("Tiếng Anh (IELTS)")',
  );
  await click(`document.getElementById('tab-certificates')`, 'tab Chứng chỉ');
  const certNames = await evaluate(
    `[...document.querySelectorAll('[role="tabpanel"] input')].map((i) => i.value).join(' | ')`,
  );
  check(
    certNames.includes('MOS') && !certNames.includes('IELTS'),
    `tab Chứng chỉ chỉ có MOS, không có IELTS (${certNames})`,
  );
  await click(`document.getElementById('tab-personal')`, 'tab Cá nhân');

  step('3. Menu "Cải thiện" → Viết chuyên nghiệp hơn → Dùng → Hoàn tác');
  await type(fieldByLabel('Họ và tên'), 'Nguyễn Văn Giả', 'Họ và tên');
  await click(visibleByText('button', 'Cải thiện'), 'Cải thiện');
  await waitFor(visibleByText('[role="menuitem"]', 'Viết chuyên nghiệp hơn'), 'menu Cải thiện');
  // Đóng bằng Esc: focus trở về nút "Cải thiện"; mở lại khi nút còn giữ focus là lúc Chrome báo
  // "Blocked aria-hidden on an element because its descendant retained focus" nếu menu là modal
  await press('Escape');
  check(
    await evaluate(`document.activeElement?.textContent.includes('Cải thiện')`),
    'Esc đóng menu, focus về nút "Cải thiện"',
  );
  const warningsBefore = consoleWarnings.length;
  await click(visibleByText('button', 'Cải thiện'), 'Cải thiện (mở lại khi nút đang giữ focus)');
  await waitFor(visibleByText('[role="menuitem"]', 'Viết chuyên nghiệp hơn'), 'menu Cải thiện');
  await sleep(300);
  check(
    consoleWarnings.length === warningsBefore &&
      !(await evaluate(`Boolean(document.querySelector('[aria-hidden="true"] :focus'))`)),
    'mở menu không gắn aria-hidden lên vùng đang giữ focus (0 cảnh báo)',
  );
  await shot('02-improve-menu');
  await click(
    visibleByText('[role="menuitem"]', 'Viết chuyên nghiệp hơn'),
    'Viết chuyên nghiệp hơn',
  );
  await waitFor(visibleByText('button', 'Dùng', true), 'đề xuất Cải thiện');
  await shot('03-improve-suggestion');
  check(
    (await value(fieldByLabel('Mục tiêu nghề nghiệp'))) === summaryAfterDraft,
    'AI KHÔNG tự ghi đè trước khi bấm Dùng',
  );
  await click(visibleByText('button', 'Dùng', true), 'Dùng');
  check(
    (await value(fieldByLabel('Mục tiêu nghề nghiệp'))).includes('giả lập'),
    'bấm Dùng → nội dung được thay',
  );
  check(
    await evaluate(`Boolean(${APPLIED_BAR_UNDO})`),
    'thanh "Đã dùng gợi ý của AI" có nút Hoàn tác riêng (không chỉ trong toast)',
  );
  await shot('03b-applied-bar');
  await click(APPLIED_BAR_UNDO, 'Hoàn tác (nút trên thanh "Đã dùng gợi ý của AI")');
  await sleep(200);
  check(
    (await value(fieldByLabel('Mục tiêu nghề nghiệp'))) === summaryAfterDraft,
    'bấm Hoàn tác trên thanh → về nội dung cũ',
  );

  step('4. "Gợi ý bằng AI" cho mục tiêu nghề nghiệp (stream)');
  await click(visibleByText('button', 'Gợi ý bằng AI'), 'Gợi ý bằng AI (mục tiêu)');
  await waitFor(
    `document.querySelector('[aria-busy="true"]') && document.querySelector('[aria-busy="true"]').textContent.length > 40`,
    'chữ hiện dần',
    10000,
  );
  const partial = await evaluate(`document.querySelector('[aria-busy="true"]').textContent.length`);
  await shot('04-summary-streaming');
  await waitFor(visibleByText('button', 'Dùng', true), 'stream xong', 15000);
  const full = (await text(`document.querySelector('[role="region"][aria-label="Gợi ý của AI"]')`))
    .length;
  check(full > partial, `chữ hiện dần (đang stream ${partial} ký tự → xong ${full} ký tự)`);
  await shot('05-summary-ready');
  await click(visibleByText('button', 'Dùng', true), 'Dùng (mục tiêu)');
  check(
    (await value(fieldByLabel('Mục tiêu nghề nghiệp'))).startsWith('Ứng viên có kinh nghiệm'),
    'mục tiêu từ stream được dùng',
  );

  step('5. Tab Kinh nghiệm: viết lại thành gạch đầu dòng (chặn số bịa)');
  await click(`document.getElementById('tab-experience')`, 'tab Kinh nghiệm');
  await click(visibleByText('button', 'Thêm kinh nghiệm'), 'Thêm kinh nghiệm');
  await type(fieldByLabel('Vị trí'), 'Kế toán tổng hợp', 'Vị trí');
  await type(fieldByLabel('Công ty'), 'Công ty TNHH Mẫu', 'Công ty');
  await type(
    fieldByLabel('Mô tả công việc'),
    'Lập báo cáo thuế hằng tháng. Đối chiếu công nợ với 12 nhà cung cấp.',
    'Mô tả',
  );
  await click(
    `${visibleByText('label', 'Thành tích nổi bật (gạch đầu dòng)')}.parentElement.querySelector('button')`,
    'Gợi ý bằng AI (gạch đầu dòng)',
  );
  await waitFor(visibleByText('[role="region"]', 'Gạch đầu dòng đề xuất'), 'gạch đầu dòng đề xuất');
  await waitFor(visibleByText('button', 'Dùng', true), 'đề xuất sẵn sàng');
  const bulletsText = await text(visibleByText('[role="region"]', 'Gạch đầu dòng đề xuất'));
  check(
    bulletsText.includes('[X%]') && !bulletsText.includes('30%'),
    'số "30%" model giả bịa ra đã bị thay bằng [X%]',
  );
  check(bulletsText.includes('12 nhà cung cấp'), 'số có trong mô tả (12) được giữ');
  check(bulletsText.includes('cần bạn tự điền'), 'có nhắc tự điền số liệu');
  await shot('06-bullets-suggestion');
  await click(visibleByText('button', 'Dùng', true), 'Dùng (gạch đầu dòng)');
  check(
    (await value(fieldByLabel('Thành tích nổi bật (gạch đầu dòng)'))).split('\n').length >= 3,
    'gạch đầu dòng đã điền vào ô',
  );
  const marks = await evaluate(
    `(() => { const f = ${fieldByLabel('Thành tích nổi bật (gạch đầu dòng)')}; const layer = f.parentElement.querySelector('[data-placeholder-marks]'); if (!layer) return null; const fr = f.getBoundingClientRect(); const m = [...layer.querySelectorAll('mark')]; return { texts: m.map((x) => x.textContent), inside: m.length > 0 && m.every((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= fr.top - 1 && r.bottom <= fr.bottom + 1 && r.left >= fr.left - 1 && r.right <= fr.right + 1; }), bg: m[0] ? getComputedStyle(m[0]).backgroundColor : '' }; })()`,
  );
  check(
    Boolean(marks?.texts.includes('[X%]') && marks.inside && marks.bg !== 'rgba(0, 0, 0, 0)'),
    `placeholder [X%] được tô vàng ngay trong ô gạch đầu dòng (${marks?.texts.join(', ')})`,
  );
  check(
    await evaluate(
      `[...${PREVIEW}.querySelectorAll('mark[data-cv-placeholder]')].some((m) => m.textContent === '[X%]')`,
    ),
    'bản xem trước trên màn hình tô vàng [X%]',
  );
  check(
    await evaluate(
      `!${PRINT_PREVIEW}.querySelector('mark') && ${PRINT_PREVIEW}.textContent.includes('[X%]')`,
    ),
    'bản in không tô vàng (chữ [X%] vẫn giữ nguyên)',
  );
  await shot('06b-placeholder-in-field');

  step('6. Tab Kỹ năng: chip gợi ý + Ngoại ngữ');
  await click(`document.getElementById('tab-skills')`, 'tab Kỹ năng');
  await click(visibleByText('button', 'Gợi ý kỹ năng bằng AI'), 'Gợi ý kỹ năng bằng AI');
  await waitFor(SKILL_CHIPS, 'chip gợi ý');
  check(
    !(await text(SKILL_CHIPS)).includes('Kế toán tổng hợp'),
    'không gợi ý lại chuyên môn đã chọn (Kế toán tổng hợp)',
  );
  const chipName = await evaluate(`${SKILL_CHIPS}.querySelector('li button').textContent.trim()`);
  await click(`${SKILL_CHIPS}.querySelector('li button')`, `chip ${chipName}`);
  await sleep(200);
  check(
    !(await text(SKILL_CHIPS)).includes(chipName),
    `bấm chip "${chipName}" → thêm vào CV, chip biến mất`,
  );
  check(
    (await value(fieldByLabel('Ngoại ngữ'))) === 'Tiếng Anh' &&
      (await value(fieldByLabel('Chứng chỉ (nếu có)'))) === 'IELTS',
    'khối Ngoại ngữ đã có "Tiếng Anh – IELTS" từ bước gợi ý',
  );
  await selectOption(fieldByLabel('Trình độ'), 'Khá', 'Trình độ');
  await replaceText(fieldByLabel('Chứng chỉ (nếu có)'), 'IELTS 7.0', 'Chứng chỉ ngoại ngữ');
  await shot('07-skills-languages');
  check(
    (await text(PREVIEW)).includes('Tiếng Anh – Khá (IELTS 7.0)'),
    'bản xem trước: "Tiếng Anh – Khá (IELTS 7.0)" trong mục NGOẠI NGỮ',
  );

  step('6b. Xuất PDF khi còn placeholder → "CV còn N chỗ cần điền" → bấm một chỗ → tới đúng ô');
  await evaluate(
    `(() => { window.__printed = 0; window.print = () => { window.__printed++; }; })()`,
  );
  await click(visibleByText('button', 'Xuất PDF'), 'Xuất PDF');
  await waitFor(
    `document.querySelector('[data-placeholder-check]')`,
    'hộp thoại "CV còn N chỗ cần điền"',
  );
  const checkTitle = await text(
    `document.querySelector('[data-placeholder-check] [data-slot="dialog-title"]')`,
  );
  const hitCount = await evaluate(`document.querySelectorAll('[data-placeholder-hit]').length`);
  check(
    checkTitle === `CV còn ${hitCount} chỗ cần điền` && hitCount > 0,
    `hộp thoại "${checkTitle}" liệt kê ${hitCount} chỗ`,
  );
  check((await evaluate('window.__printed')) === 0, 'chưa in khi người dùng chưa chọn');
  await shot('07a-placeholder-check');
  await click(
    `[...document.querySelectorAll('[data-placeholder-hit]')].find((b) => b.dataset.placeholderHit.startsWith('work.0.highlights'))`,
    'chỗ [X%] trong Kinh nghiệm',
  );
  await waitFor(`!document.querySelector('[data-placeholder-check]')`, 'hộp thoại đóng');
  await sleep(400);
  const jumped = await evaluate(
    `(() => { const el = document.activeElement; return { tab: document.querySelector('[role="tab"][data-state="active"]')?.id, tag: el?.tagName, selected: el?.value?.slice(el.selectionStart, el.selectionEnd) }; })()`,
  );
  check(
    jumped.tab === 'tab-experience' && jumped.tag === 'TEXTAREA' && jumped.selected === '[X%]',
    `bấm một chỗ → mở tab Kinh nghiệm, con trỏ ở ô đó và chọn sẵn "${jumped.selected}"`,
  );
  await click(visibleByText('button', 'Xuất PDF'), 'Xuất PDF (lần 2)');
  await waitFor(`document.querySelector('[data-placeholder-check]')`, 'hộp thoại lần 2');
  await click(visibleByText('[data-placeholder-check] button', 'Vẫn xuất PDF'), 'Vẫn xuất PDF');
  await waitFor('window.__printed === 1', 'mở hộp thoại in', 5000);
  ok('"Vẫn xuất PDF" vẫn cho xuất');

  step(
    '6c. Up CV có sẵn (model giả): chọn file → đồng ý → xem lại; không ghi gì trước khi xác nhận',
  );
  await click(`document.getElementById('tab-personal')`, 'tab Cá nhân');
  const previewBefore = await text(PREVIEW);
  const openParse = async () => {
    await click(`document.querySelector('button[aria-label="Thêm tùy chọn"]')`, 'menu ⋯');
    await waitFor(visibleByText('[role="menuitem"]', 'Up CV có sẵn'), 'mục "Up CV có sẵn"');
    await click(visibleByText('[role="menuitem"]', 'Up CV có sẵn'), 'Up CV có sẵn');
    await waitFor(`document.querySelector('[data-parse-step="upload"]')`, 'hộp thoại tải CV');
  };
  const analyse = async (file) => {
    await setFile(PARSE_INPUT, join(FIXTURES, file));
    await click(`${PARSE_DIALOG}.querySelector('[role="checkbox"]')`, 'tick đồng ý xử lý dữ liệu');
    await click(visibleByText('[data-parse-step] button', 'Phân tích CV'), 'Phân tích CV');
    await waitFor(`document.querySelector('[data-parse-step="review"]')`, 'màn xem lại', 30000);
    await settle(PARSE_DIALOG);
  };
  await openParse();
  const uploadText = await text(PARSE_DIALOG);
  check(!uploadText.includes('sắp có'), 'đã bỏ "sắp có"');
  if (status.freeTier) {
    check(
      uploadText.includes('Bản demo đang dùng key miễn phí — không tải CV thật'),
      'cảnh báo "Bản demo đang dùng key miễn phí — không tải CV thật" (CV_AI_FREE_TIER=true)',
    );
  }
  check(
    uploadText.includes('Tôi đồng ý') && uploadText.includes('chờ bộ phận pháp lý duyệt'),
    'có dòng xin đồng ý xử lý dữ liệu (bản tạm, chờ pháp lý duyệt)',
  );
  writeFileSync(join(profile, 'cv-cu.doc'), 'File Word cũ giả');
  await setFile(PARSE_INPUT, join(profile, 'cv-cu.doc'));
  check(
    (await text(PARSE_DIALOG)).includes('lưu lại thành DOCX hoặc PDF'),
    'chọn file .doc → báo lỗi tiếng Việt, gợi ý lưu lại thành DOCX/PDF',
  );
  writeFileSync(join(profile, 'cv-qua-lon.pdf'), Buffer.alloc(5 * 1024 * 1024 + 10, 0x20));
  await setFile(PARSE_INPUT, join(profile, 'cv-qua-lon.pdf'));
  check((await text(PARSE_DIALOG)).includes('vượt quá 5 MB'), 'file > 5 MB → báo lỗi tiếng Việt');
  await setFile(PARSE_INPUT, join(FIXTURES, 'vi-2cot-marketing.pdf'));
  check(
    (await text(`${PARSE_DIALOG}.querySelector('[data-selected-file]')`)).includes(
      'vi-2cot-marketing.pdf',
    ),
    'chọn file PDF hợp lệ → hiện tên file',
  );
  check(
    await evaluate(`${visibleByText('[data-parse-step] button', 'Phân tích CV')}.disabled`),
    'chưa tick đồng ý → chưa bấm được "Phân tích CV"',
  );
  await click(`${PARSE_DIALOG}.querySelector('[role="checkbox"]')`, 'tick đồng ý xử lý dữ liệu');
  await shot('07b-parse-upload');
  await click(visibleByText('[data-parse-step] button', 'Phân tích CV'), 'Phân tích CV');
  await waitFor(`document.querySelector('[data-parse-step="review"]')`, 'màn xem lại', 30000);
  await settle(PARSE_DIALOG);
  await shot('07c-parse-review');
  const reviewText = await text(PARSE_DIALOG);
  check((await text(PREVIEW)) === previewBefore, 'đang xem lại: CV chưa bị đổi');
  const address = await evaluate(
    `(() => { const el = document.querySelector('[data-uncertain-field="basics.location.address"]'); return el ? { applied: el.dataset.applied, text: el.textContent } : null; })()`,
  );
  check(
    address?.applied === 'false' &&
      address.text.includes('Sanitizer and gmail.com') &&
      address.text.includes('nhận nhầm'),
    'địa chỉ "Sanitizer and gmail.com" bị giữ lại, tô vàng kèm lý do (lỗi a)',
  );
  check(!/[\uE000-\uF8FF▯□]/u.test(reviewText), 'không còn ký tự icon "▯" (lỗi b)');
  check(
    reviewText.includes('Lê Thị Mai') && reviewText.includes('lethimai.marketing@example.com'),
    'họ tên, email đọc đúng',
  );
  check(
    (await text(`${PARSE_DIALOG}.querySelector('[aria-label="Ngôn ngữ CV"]')`)).includes(
      'Tiếng Việt',
    ),
    'ngôn ngữ CV tự đặt theo ngôn ngữ nhận diện (Tiếng Việt)',
  );
  check(
    await evaluate(
      `document.querySelector('[data-parse-section="basics"] input[value="merge"]').checked`,
    ),
    'mục Thông tin cá nhân mặc định "Gộp" (CV đang có dữ liệu)',
  );
  await click(visibleByText('[data-parse-step] button', 'Hủy, không dùng'), 'Hủy, không dùng');
  await waitFor(`!${PARSE_DIALOG}`, 'hộp thoại đóng');
  check((await text(PREVIEW)) === previewBefore, 'bấm Hủy → CV không đổi');

  await openParse();
  await analyse('vi-2cot-marketing.pdf');
  await click(
    `[...document.querySelectorAll('[data-parse-section="basics"] label')].find((l) => l.textContent.trim() === 'Ghi đè')`,
    'Thông tin cá nhân: Ghi đè',
  );
  check(
    await evaluate(
      `document.querySelector('[data-parse-section="basics"] input[value="overwrite"]').checked`,
    ),
    'chọn "Ghi đè" cho mục Thông tin cá nhân',
  );
  check((await text(PREVIEW)) === previewBefore, 'đổi lựa chọn vẫn chưa ghi gì vào CV');
  await click(visibleByText('[data-parse-step] button', 'Áp dụng vào CV'), 'Áp dụng vào CV');
  await waitFor(`!${PARSE_DIALOG}`, 'hộp thoại đóng sau khi áp dụng');
  check(
    (await value(fieldByLabel('Họ và tên'))) === 'Lê Thị Mai' &&
      (await value(fieldByLabel('Email'))) === 'lethimai.marketing@example.com',
    'bấm "Áp dụng vào CV" → họ tên, email theo file',
  );
  check(
    (await value(fieldByLabel('Địa chỉ'))) !== 'Sanitizer and gmail.com',
    'địa chỉ bị giữ lại không được điền (chưa tick "Vẫn dùng")',
  );
  const APPLIED_TOAST = `[...document.querySelectorAll('[data-sonner-toast]')].find((t) => t.textContent.includes('Đã áp dụng dữ liệu từ CV'))`;
  // Toast trượt vào từ mép trên: chờ nằm yên rồi mới bấm
  await waitFor(`${APPLIED_TOAST}?.getBoundingClientRect().top >= 0`, 'toast "Đã áp dụng…"');
  await sleep(400);
  await shot('07d-after-apply');
  await click(
    `[...${APPLIED_TOAST}.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Hoàn tác')`,
    'Hoàn tác (toast)',
  );
  await sleep(300);
  check(
    (await value(fieldByLabel('Họ và tên'))) === 'Nguyễn Văn Giả' &&
      (await text(PREVIEW)) === previewBefore,
    'Hoàn tác → CV về như trước khi tải lên',
  );

  step('7. Lưu bản nháp → tải lại → đúng dữ liệu');
  check(
    await evaluate(`document.body.textContent.includes('Có thay đổi chưa lưu')`),
    'hiện "Có thay đổi chưa lưu"',
  );
  await click(visibleByText('button', 'Lưu bản nháp'), 'Lưu bản nháp');
  await waitFor(`document.body.textContent.includes('Đã lưu lúc')`, 'đã lưu', 10000);
  ok('hiện "Đã lưu lúc …"');
  await navigate(`${BASE}${draftUrl}`);
  await waitFor(fieldByLabel('Họ và tên'), 'trình soạn sau khi tải lại');
  check(
    (await value(fieldByLabel('Họ và tên'))) === 'Nguyễn Văn Giả',
    'họ tên còn nguyên sau khi tải lại',
  );
  check((await value(fieldByLabel('Chức danh'))) === chosenTitle, 'chức danh còn nguyên');
  check(
    (await value(fieldByLabel('Mục tiêu nghề nghiệp'))).startsWith('Ứng viên có kinh nghiệm'),
    'mục tiêu còn nguyên',
  );
  const reloaded = await text(PREVIEW);
  check(
    reloaded.includes('IELTS 7.0') &&
      reloaded.includes('12 nhà cung cấp') &&
      reloaded.includes(chipName),
    'ngoại ngữ, gạch đầu dòng, kỹ năng còn nguyên',
  );
  check(
    !(await evaluate(`Boolean(${visibleByText('legend', 'Mục tiêu nghề nghiệp (chọn 1)')})`)),
    'tải lại không gọi lại bước gợi ý',
  );
  await waitFor(visibleByText('p', 'lượt AI hôm nay'), 'dòng số lượt sau khi tải lại');
  ok(`vừa mở trang đã thấy "${await text(visibleByText('p', 'lượt AI hôm nay'))}"`);
  await shot('08-reloaded');

  step('8. Cảnh báo khi rời trang mà còn thay đổi chưa lưu');
  await type(fieldByLabel('Tỉnh / Thành phố'), 'Hà Nội', 'Tỉnh / Thành phố');
  dialogAccept = false;
  await click(`document.querySelector('header a[href="/tao-cv"]')`, 'link cv-assist ở header');
  await sleep(500);
  check(
    dialogs.at(-1)?.includes('thay đổi chưa lưu') &&
      (await evaluate('location.pathname')) === draftUrl,
    'hỏi xác nhận; bấm Hủy thì ở lại trang',
  );
  dialogAccept = true;

  step('9. Giao diện ở 1000px: thanh công cụ không tràn');
  await viewport(1000, 800);
  await sleep(500);
  const row = await evaluate(
    `(() => { const a = ${visibleByText('button', 'Lưu bản nháp')}.getBoundingClientRect(); const b = ${visibleByText('button', 'Xuất PDF')}.getBoundingClientRect(); return { save: a.top, pdf: b.top, right: b.right }; })()`,
  );
  check(
    row.save === row.pdf && row.right <= 1000,
    `"Lưu bản nháp" và "Xuất PDF" cùng một hàng (mép phải ${Math.round(row.right)}px)`,
  );
  check(
    (await evaluate('document.documentElement.scrollWidth')) <= 1000,
    'không có thanh cuộn ngang ở 1000px',
  );
  await shot('09-toolbar-1000', { x: 0, y: 0, width: 1000, height: 260 });

  step('10. Giao diện ở 390px');
  await viewport(390, 844, true);
  await navigate(`${BASE}${draftUrl}`);
  await waitFor(fieldByLabel('Họ và tên'), 'trình soạn 390px');
  const layout = await evaluate(
    `(() => { const list = document.querySelector('[role="tablist"]'); const tabs = [...list.querySelectorAll('[role="tab"]')]; return { scrollWidth: document.documentElement.scrollWidth, oneRow: new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size === 1, listScrolls: list.scrollWidth > list.clientWidth }; })()`,
  );
  check(
    layout.scrollWidth <= 390,
    `trang không tràn ngang ở 390px (scrollWidth ${layout.scrollWidth})`,
  );
  check(layout.oneRow && layout.listScrolls, 'dãy tab một hàng, cuộn ngang được');
  await waitFor(visibleByText('p', 'lượt AI hôm nay'), 'dòng số lượt ở 390px');
  const quotaBox = await evaluate(
    `(() => { const r = ${visibleByText('p', 'lượt AI hôm nay')}.getBoundingClientRect(); return { right: r.right, height: r.height }; })()`,
  );
  check(
    quotaBox.right <= 390 && quotaBox.height < 24,
    'dòng "Còn N/30 lượt AI hôm nay" hiện ở 390px, gọn một dòng',
  );
  const fade = (side) => `document.querySelector('[data-tabs-fade="${side}"]').dataset.visible`;
  await sleep(300);
  check(
    (await evaluate(fade('right'))) === 'true' && (await evaluate(fade('left'))) === 'false',
    'mép phải dãy tab có lớp mờ (còn tab bên phải), mép trái không',
  );
  await type(fieldByLabel('Tỉnh / Thành phố'), ' ', 'sửa một ô (390px)');
  await sleep(200);
  const saveStatus = await evaluate(
    `(() => { const el = document.querySelector('[data-save-status]'); const r = el.getBoundingClientRect(); return { text: el.textContent, right: r.right, full: el.scrollWidth <= el.clientWidth + 1 }; })()`,
  );
  check(
    saveStatus.text === 'Có thay đổi chưa lưu' && saveStatus.right <= 390 && saveStatus.full,
    `"${saveStatus.text}" hiện đủ, không bị cắt ở 390px`,
  );
  check(
    await evaluate(`Boolean(document.querySelector('[data-unsaved-dot]'))`),
    'nút "Lưu bản nháp" có chấm cam khi còn thay đổi chưa lưu',
  );
  await shot('10-mobile-top');
  await evaluate(
    `(() => { const l = document.querySelector('[role="tablist"]'); l.scrollLeft = l.scrollWidth; })()`,
  );
  await sleep(400);
  check(
    (await evaluate(fade('right'))) === 'false' && (await evaluate(fade('left'))) === 'true',
    'cuộn hết sang phải → lớp mờ chuyển sang mép trái',
  );
  await shot('11-mobile-tabs-end', { x: 0, y: 0, width: 390, height: 320 });
  await click(`document.getElementById('tab-skills')`, 'tab Kỹ năng (390px)');
  await sleep(500);
  check(
    await evaluate(
      `(() => { const t = document.getElementById('tab-skills').getBoundingClientRect(); return t.left >= 0 && t.right <= 390; })()`,
    ),
    'tab vừa chọn được cuộn vào tầm nhìn',
  );
  await shot('12-mobile-skills');
  await click(`document.getElementById('tab-personal')`, 'tab Cá nhân (390px)');
  await click(visibleByText('button', 'Cải thiện'), 'Cải thiện (390px)');
  await waitFor(visibleByText('[role="menuitem"]', 'Viết ngắn gọn hơn'), 'menu ở 390px');
  await click(visibleByText('[role="menuitem"]', 'Viết ngắn gọn hơn'), 'Viết ngắn gọn hơn');
  await waitFor(visibleByText('button', 'Dùng', true), 'đề xuất ở 390px');
  await shot('13-mobile-improve');
  check(
    (await evaluate('document.documentElement.scrollWidth')) <= 390,
    'khung đề xuất không làm tràn ngang ở 390px',
  );
  const summaryBefore390 = await value(fieldByLabel('Mục tiêu nghề nghiệp'));
  await click(visibleByText('button', 'Dùng', true), 'Dùng (390px)');
  const barUndo = await evaluate(
    `(() => { const b = ${APPLIED_BAR_UNDO}; if (!b) return null; const r = b.getBoundingClientRect(); return { left: r.left, right: r.right }; })()`,
  );
  check(
    barUndo !== null && barUndo.left >= 0 && barUndo.right <= 390,
    'thanh "Đã dùng gợi ý của AI" có nút Hoàn tác, nằm gọn trong màn hình 390px',
  );
  await shot('14-mobile-applied-bar');
  await click(APPLIED_BAR_UNDO, 'Hoàn tác trên thanh (390px)');
  await sleep(200);
  check(
    (await value(fieldByLabel('Mục tiêu nghề nghiệp'))) === summaryBefore390,
    'Hoàn tác trên thanh ở 390px → về nội dung cũ',
  );

  step('11. /tao-cv: "Up CV có sẵn" → ảnh chụp CV → tạo CV (390px)');
  dialogAccept = true;
  await navigate(`${BASE}/tao-cv`);
  check(
    !(await evaluate(`document.body.textContent.includes('Sắp có')`)),
    'thẻ "Up CV có sẵn" không còn nhãn "Sắp có"',
  );
  await waitFor(
    `${visibleByText('button', 'Tải CV lên')} && !${visibleByText('button', 'Tải CV lên')}.disabled`,
    'nút "Tải CV lên" bật',
  );
  await click(visibleByText('button', 'Tải CV lên'), 'Tải CV lên');
  await waitFor(`document.querySelector('[data-parse-step="upload"]')`, 'hộp thoại tải CV');
  await analyse('vi-2cot-anh-chup.png');
  const photoReview = await text(PARSE_DIALOG);
  check(
    photoReview.includes('ảnh chụp hoặc bản scan'),
    'ảnh chụp: cảnh báo không đối chiếu được với chữ trong file',
  );
  const box = await evaluate(
    `(() => { const r = ${PARSE_DIALOG}.getBoundingClientRect(); return { left: r.left, right: r.right }; })()`,
  );
  check(
    box.left >= 0 &&
      box.right <= 390 &&
      (await evaluate('document.documentElement.scrollWidth')) <= 390,
    'màn xem lại vừa màn hình 390px',
  );
  await shot('15-mobile-parse-review');
  await click(
    `document.querySelector('[data-uncertain-field="basics.name"] [role="checkbox"]')`,
    'Vẫn dùng: họ tên',
  );
  await click(visibleByText('[data-parse-step] button', 'Tạo CV từ dữ liệu này'), 'Tạo CV');
  await waitFor(
    `/\\/tao-cv\\/soan\\/[0-9a-f-]{36}/.test(location.pathname)`,
    'mở trình soạn với CV vừa tạo',
    20000,
  );
  await waitFor(fieldByLabel('Họ và tên'), 'trình soạn');
  check(
    (await value(fieldByLabel('Họ và tên'))) === 'Lê Thị Mai' &&
      (await value(fieldByLabel('Email'))) === '',
    'CV mới: họ tên đã tick "Vẫn dùng" được điền, email chưa tick thì để trống',
  );
  await shot('16-mobile-created-from-photo');
} catch (error) {
  failures++;
  console.log(`\n✘ DỪNG: ${error.message}`);
  await shot('zz-error').catch(() => {});
} finally {
  console.log(`\nLỗi console trong trình duyệt: ${consoleErrors.length}`);
  for (const e of consoleErrors.slice(0, 10)) console.log(`  - ${e}`);
  if (consoleErrors.length) failures++;
  console.log(`Cảnh báo console trong trình duyệt: ${consoleWarnings.length}`);
  for (const w of consoleWarnings.slice(0, 10)) console.log(`  - ${w}`);
  if (consoleWarnings.length) failures++;
  console.log(
    failures ? `\nKẾT QUẢ: ${failures} kiểm tra không đạt` : '\nKẾT QUẢ: tất cả kiểm tra đều đạt',
  );
  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
  process.exit(failures ? 1 : 0);
}
