#!/usr/bin/env node
/**
 * Sinh lại các CV GIẢ trong fixtures/cv-samples/ từ nguồn ở fixtures/cv-samples/src/ (HTML, DOCX dạng .mjs).
 * Chỉ cần chạy khi sửa nguồn; file đã sinh được commit nên test không phụ thuộc script này.
 *
 *   npm run fixtures:build            # sinh tất cả
 *   npm run fixtures:build -- vi-1cot-ke-toan en-anh-chup
 *
 * Cần macOS (sips cho JPG, zip cho DOCX) và Google Chrome (PDF, PNG).
 * Đặt CHROME_PATH nếu Chrome không nằm ở vị trí mặc định.
 *
 * DOCX được tự viết (WordprocessingML tối thiểu, có bảng thật) từ src/<tên>.docx.mjs, vì textutil
 * của macOS làm phẳng bảng thành đoạn văn, trong khi CV Word thường dàn trang bằng bảng.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIR = join(ROOT, 'fixtures', 'cv-samples');
const SRC = join(DIR, 'src');
const CHROME =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

/** Mẫu và định dạng đầu ra. en-sales.txt là file viết tay, không cần sinh. */
const FIXTURES = [
  { name: 'vi-2cot-marketing', output: 'pdf' },
  { name: 'vi-1cot-ke-toan', output: 'pdf' },
  { name: 'en-1cot-data-analyst', output: 'pdf' },
  { name: 'en-2cot-frontend', output: 'pdf' },
  { name: 'vi-1cot-nhan-su', output: 'docx' },
  { name: 'vi-2cot-anh-chup', output: 'png' },
  { name: 'en-anh-chup', output: 'jpg' },
];

/** Khung trang của hai mẫu ảnh chụp (khớp kích thước body trong HTML). */
const PHOTO_WINDOW = '1000,1380';

const only = process.argv.slice(2);
const selected = only.length ? FIXTURES.filter((f) => only.includes(f.name)) : FIXTURES;
if (only.length && selected.length !== only.length) {
  console.error(
    `Không có mẫu: ${only.filter((n) => !FIXTURES.some((f) => f.name === n)).join(', ')}`,
  );
  process.exit(1);
}
if (process.platform !== 'darwin') {
  console.error('Script này cần macOS (sips, zip).');
  process.exit(1);
}
if (!existsSync(CHROME)) {
  console.error(`Không thấy Chrome ở "${CHROME}". Đặt CHROME_PATH trỏ tới Chrome.`);
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), 'cv-fixtures-chrome-'));

function chrome(args, source) {
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      `--user-data-dir=${profile}`,
      ...args,
      pathToFileURL(source).href,
    ],
    { stdio: ['ignore', 'ignore', 'ignore'] },
  );
}

// --- DOCX ----------------------------------------------------------------------------------------

const xml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function run(text, { bold = false, size = 22 } = {}) {
  const props = `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/></w:rPr>`;
  return `<w:r>${props}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
}

const paragraph = (text, style) => `<w:p>${text ? run(text, style) : ''}</w:p>`;

/** Ô bảng: "\n" tách đoạn; "**…**" ở dòng đầu thì in đậm. */
function cell(text, width) {
  const lines = text.split('\n');
  const body = lines
    .map((line) => {
      const bold = /^\*\*(.*)\*\*$/.exec(line);
      return bold ? paragraph(bold[1], { bold: true }) : paragraph(line);
    })
    .join('');
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${body || '<w:p/>'}</w:tc>`;
}

function table(rows) {
  const columns = Math.max(...rows.map((r) => r.length));
  const width = Math.floor(9600 / columns);
  const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`;
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('');
  return [
    `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr>`,
    `<w:tblGrid>${'<w:gridCol w:w="' + width + '"/>'.repeat(columns)}</w:tblGrid>`,
    ...rows.map((r) => `<w:tr>${r.map((c) => cell(c, width)).join('')}</w:tr>`),
    '</w:tbl>',
  ].join('');
}

function documentXml(blocks) {
  const body = blocks
    .map((b) => {
      if (b.title) return paragraph(b.title, { bold: true, size: 36 });
      if (b.subtitle) return paragraph(b.subtitle, { size: 24 });
      if (b.heading) return paragraph(b.heading, { bold: true, size: 24 });
      if (b.p) return paragraph(b.p, { bold: Boolean(b.bold) });
      if (b.table) return table(b.table) + '<w:p/>';
      throw new Error(`Khối không hợp lệ: ${JSON.stringify(b)}`);
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

async function buildDocx(name, target) {
  const { default: blocks } = await import(pathToFileURL(join(SRC, `${name}.docx.mjs`)).href);
  const dir = join(profile, `${name}-docx`);
  mkdirSync(join(dir, '_rels'), { recursive: true });
  mkdirSync(join(dir, 'word'), { recursive: true });
  writeFileSync(join(dir, '[Content_Types].xml'), CONTENT_TYPES);
  writeFileSync(join(dir, '_rels', '.rels'), ROOT_RELS);
  writeFileSync(join(dir, 'word', 'document.xml'), documentXml(blocks));
  rmSync(target, { force: true });
  execFileSync('zip', ['-X', '-q', '-r', target, '[Content_Types].xml', '_rels', 'word'], {
    cwd: dir,
  });
}

// --- Sinh -----------------------------------------------------------------------------------------

try {
  for (const { name, output } of selected) {
    const source = join(SRC, `${name}.html`);
    const target = join(DIR, `${name}.${output}`);
    if (output === 'pdf') {
      chrome(['--no-pdf-header-footer', `--print-to-pdf=${target}`], source);
    } else if (output === 'png') {
      chrome(
        [
          '--force-device-scale-factor=1',
          `--window-size=${PHOTO_WINDOW}`,
          `--screenshot=${target}`,
        ],
        source,
      );
    } else if (output === 'jpg') {
      const png = join(profile, `${name}.png`);
      chrome(
        ['--force-device-scale-factor=1', `--window-size=${PHOTO_WINDOW}`, `--screenshot=${png}`],
        source,
      );
      execFileSync(
        'sips',
        ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', png, '--out', target],
        {
          stdio: 'ignore',
        },
      );
    } else if (output === 'docx') {
      await buildDocx(name, target);
    }
    const kb = Math.round(statSync(target).size / 1024);
    console.log(`✓ ${name}.${output} (${kb} KB)`);
  }
} finally {
  rmSync(profile, { recursive: true, force: true });
}
