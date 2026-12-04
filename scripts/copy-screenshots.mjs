#!/usr/bin/env node
/**
 * Chép các ảnh chụp màn hình chính từ lần chạy E2E gần nhất (e2e/output/, model giả, dữ liệu giả)
 * sang docs/cv-assist/screenshots/ để dùng trong tài liệu và buổi demo.
 *
 *   npm run e2e                 # với dev server chạy model giả
 *   npm run docs:screenshots
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOC_SHOTS as SHOTS } from '../e2e/doc-shots.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FROM = resolve(process.env.E2E_OUTPUT ?? join(ROOT, 'e2e', 'output'));
const TO = join(ROOT, 'docs', 'cv-assist', 'screenshots');

const missing = Object.keys(SHOTS).filter((name) => !existsSync(join(FROM, `${name}.png`)));
if (missing.length > 0) {
  console.error(`Thiếu ảnh trong ${FROM}: ${missing.join(', ')}. Chạy npm run e2e trước.`);
  process.exit(1);
}
mkdirSync(TO, { recursive: true });
for (const [from, to] of Object.entries(SHOTS)) {
  copyFileSync(join(FROM, `${from}.png`), join(TO, `${to}.png`));
}
console.log(`Đã chép ${Object.keys(SHOTS).length} ảnh vào docs/cv-assist/screenshots/`);
