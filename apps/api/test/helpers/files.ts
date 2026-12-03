import { readFileSync } from 'node:fs';
import { authHeaders } from './app.js';

/** Đọc một CV giả trong fixtures/cv-samples (mọi thông tin trong đó là giả). */
export function fixture(name: string): Buffer {
  return readFileSync(new URL(`../../../../fixtures/cv-samples/${name}`, import.meta.url));
}

/** Đáp án của một fixture (`<tên>.expected.json`). */
export function expected(name: string): ExpectedCv {
  return JSON.parse(
    readFileSync(
      new URL(`../../../../fixtures/cv-samples/${name}.expected.json`, import.meta.url),
      'utf8',
    ),
  ) as ExpectedCv;
}

export interface ExpectedCv {
  file: string;
  detectedLanguage: 'vi' | 'en';
  hasTextLayer: boolean;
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

/**
 * PDF tối thiểu hợp lệ (font Helvetica, chữ ASCII) với mỗi phần tử của `pages` là chữ của một trang.
 * Chuỗi rỗng = trang không có chữ (giống bản scan).
 */
export function minimalPdf(pages: readonly string[]): Buffer {
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((text, i) => {
    const pageId = pageIds[i]!;
    const escaped = text.replace(/[\\()]/g, (c) => `\\${c}`);
    const stream = text ? `BT /F1 11 Tf 50 780 Td (${escaped}) Tj ET` : '';
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(body, 'latin1');
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/** POST multipart tới /api/cv-ai/parse. `consent` = null thì không gửi trường consent. */
export function postParse(
  baseUrl: string,
  file: { bytes: Uint8Array; name: string; type?: string } | null,
  consent: string | null = 'true',
) {
  const form = new FormData();
  if (consent !== null) form.set('consent', consent);
  if (file) {
    form.set(
      'file',
      new Blob([new Uint8Array(file.bytes)], { type: file.type ?? 'application/octet-stream' }),
      file.name,
    );
  }
  return fetch(`${baseUrl}/api/cv-ai/parse`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  });
}
