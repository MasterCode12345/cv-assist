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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FROM = resolve(process.env.E2E_OUTPUT ?? join(ROOT, 'e2e', 'output'));
const TO = join(ROOT, 'docs', 'cv-assist', 'screenshots');

/** Ảnh của e2e → tên trong tài liệu (giữ số thứ tự theo luồng demo). */
const SHOTS = {
  '01-draft-suggestions': '01-tao-cv-goi-y-ai',
  '03-improve-suggestion': '02-cai-thien-doan-van',
  '06-bullets-suggestion': '03-gach-dau-dong-chan-so-bia',
  '07a-placeholder-check': '04-xuat-pdf-con-cho-trong',
  '07c-parse-review': '05-up-cv-xem-lai',
  '09a-review-panel': '06-kiem-tra-cv-diem',
  '09b-review-ai': '07-kiem-tra-cv-gop-y-ai',
  '19-match-result': '08-so-voi-tin-tuyen-dung',
  '21-translate-review': '09-dich-toan-bo-cv',
  '17-admin-stats': '10-thong-ke-admin',
  '14b-mobile-review': '11-mobile-kiem-tra-cv',
  '20-mobile-match-result': '12-mobile-so-voi-tin',
  '22-mobile-translate-review': '13-mobile-dich-cv',
};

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
