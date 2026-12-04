import { deflateRawSync } from 'node:zlib';
import { ErrorResponseSchema } from '@cv-assist/cv-schema';
import { describe, expect, it, vi } from 'vitest';
import { MOCK_PARSED_CV } from '../../src/ai/mock-parse.js';
import { extractDocument } from '../../src/features/parse/extract.js';
import { checkZipSize } from '../../src/features/parse/zip-guard.js';
import { createAiTestContext, withServer } from '../helpers/app.js';
import { fixture, postParse } from '../helpers/files.js';
import { jsonResult, type DoGenerate } from '../helpers/mock-ai.js';

interface Entry {
  name: string;
  data: Buffer;
  /** Kích thước sau giải nén khai trong file (mặc định khai đúng). */
  declared?: number;
  stored?: boolean;
}

/** Tạo file zip tối thiểu (local header + dữ liệu + central directory + EOCD); CRC để 0. */
function buildZip(entries: Entry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const body = entry.stored ? entry.data : deflateRawSync(entry.data);
    const method = entry.stored ? 0 : 8;
    const declared = entry.declared ?? entry.data.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(declared, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(declared, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const centralDirectory = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDirectory, eocd]);
}

const MB = 1024 * 1024;
const LIMITS = { maxUncompressedBytes: 4 * MB, maxEntries: 50 };
const xml = (size: number) => Buffer.alloc(size, 0x20);

describe('checkZipSize (chặn zip bomb trong DOCX)', () => {
  it('DOCX thật trong fixtures: đạt, đếm đúng số mục', () => {
    const result = checkZipSize(fixture('vi-1cot-nhan-su.docx'));
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.entries).toBeGreaterThan(3);
  });

  it('file nhỏ giải nén ra quá giới hạn → too-large (cả khi khai đúng lẫn khai gian kích thước)', () => {
    const honest = buildZip([{ name: 'word/document.xml', data: xml(5 * MB) }]);
    expect(honest.length).toBeLessThan(50_000);
    expect(checkZipSize(honest, LIMITS)).toEqual({ ok: false, reason: 'too-large' });
    const lying = buildZip([{ name: 'word/document.xml', data: xml(5 * MB), declared: 100 }]);
    expect(checkZipSize(lying, LIMITS)).toEqual({ ok: false, reason: 'too-large' });
    // Nhiều mục nhỏ cộng lại vượt giới hạn
    const many = buildZip(
      Array.from({ length: 5 }, (_, i) => ({ name: `word/part${i}.xml`, data: xml(MB) })),
    );
    expect(checkZipSize(many, LIMITS)).toEqual({ ok: false, reason: 'too-large' });
  });

  it('trong giới hạn → ok; quá nhiều mục → too-large; hỏng → corrupt', () => {
    const small = buildZip([
      { name: 'word/document.xml', data: xml(MB) },
      { name: 'word/media/a.png', data: xml(1000), stored: true },
    ]);
    expect(checkZipSize(small, LIMITS)).toEqual({
      ok: true,
      entries: 2,
      uncompressedBytes: MB + 1000,
    });
    const tooMany = buildZip(
      Array.from({ length: 51 }, (_, i) => ({ name: `f${i}`, data: xml(10) })),
    );
    expect(checkZipSize(tooMany, LIMITS)).toEqual({ ok: false, reason: 'too-large' });
    expect(checkZipSize(Buffer.from('PK\u0003\u0004 không phải zip'), LIMITS)).toEqual({
      ok: false,
      reason: 'corrupt',
    });
    const truncated = small.subarray(0, small.length - 30);
    expect(checkZipSize(truncated, LIMITS).ok).toBe(false);
  });

  it('extractDocument: DOCX zip bomb → INPUT_TOO_LONG trước khi mammoth giải nén', async () => {
    const bomb = buildZip([{ name: 'word/document.xml', data: xml(60 * MB) }]);
    await expect(extractDocument(bomb, 'docx', { maxPages: 5 })).rejects.toMatchObject({
      code: 'INPUT_TOO_LONG',
    });
  });

  it('POST /parse với DOCX zip bomb → 413, không gọi model, không trừ lượt', async () => {
    const main = vi.fn<DoGenerate>(async () => jsonResult(MOCK_PARSED_CV));
    const { app, stores } = createAiTestContext({ doGenerate: { main } });
    const bomb = buildZip([{ name: 'word/document.xml', data: xml(60 * MB) }]);
    expect(bomb.length).toBeLessThan(5 * MB);
    await withServer(app, async (baseUrl) => {
      const res = await postParse(baseUrl, { bytes: bomb, name: 'cv.docx' });
      expect(res.status).toBe(413);
      expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe('INPUT_TOO_LONG');
    });
    expect(main).not.toHaveBeenCalled();
    expect(stores.data.requests.at(-1)).toMatchObject({ feature: 'parse', status: 'error' });
  });
});
