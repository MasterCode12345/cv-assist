import { inflateRawSync } from 'node:zlib';

/*
 * Chặn "zip bomb" ở DOCX (file zip): file ≤ 5 MB nhưng giải nén ra hàng GB làm hết bộ nhớ khi
 * mammoth (JSZip) đọc. Kiểm TRƯỚC khi đưa cho mammoth: đọc danh mục của file zip rồi giải nén thử
 * từng mục với giới hạn đầu ra (`maxOutputLength`), nên kích thước khai gian trong file cũng không
 * vượt được giới hạn. Chỉ dùng node:zlib, không thêm thư viện.
 */

export const DOCX_LIMITS = {
  /** Tổng dung lượng sau giải nén. DOCX CV thật thường dưới 10 MB (ảnh nén sẵn, XML nén ~10 lần). */
  maxUncompressedBytes: 50 * 1024 * 1024,
  maxEntries: 2000,
};

export type ZipCheck =
  | { ok: true; entries: number; uncompressedBytes: number }
  | { ok: false; reason: 'too-large' | 'corrupt' };

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const STORED = 0;
const DEFLATED = 8;

const tooLarge: ZipCheck = { ok: false, reason: 'too-large' };
const corrupt: ZipCheck = { ok: false, reason: 'corrupt' };

/** Vị trí bản ghi "end of central directory" (trong 22 + 65535 byte cuối), -1 nếu không có. */
function findEndOfCentralDirectory(buffer: Buffer): number {
  const lowest = Math.max(0, buffer.length - 22 - 0xffff);
  for (let i = buffer.length - 22; i >= lowest; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) return i;
  }
  return -1;
}

const isOutputTooLarge = (error: unknown) =>
  error instanceof RangeError ||
  (typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ERR_BUFFER_TOO_LARGE');

/** Kiểm tổng dung lượng sau giải nén của một file zip, không giữ lại nội dung đã giải nén. */
export function checkZipSize(buffer: Buffer, limits = DOCX_LIMITS): ZipCheck {
  if (buffer.length < 22) return corrupt;
  const eocd = findEndOfCentralDirectory(buffer);
  if (eocd < 0) return corrupt;
  const entries = buffer.readUInt16LE(eocd + 10);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  // ZIP64 (0xFFFF / 0xFFFFFFFF) không cần cho một DOCX ≤ 5 MB
  if (entries === 0xffff || centralOffset === 0xffffffff) return corrupt;
  if (entries > limits.maxEntries) return tooLarge;

  let position = centralOffset;
  let total = 0;
  for (let i = 0; i < entries; i++) {
    if (position + 46 > buffer.length || buffer.readUInt32LE(position) !== CENTRAL_SIGNATURE) {
      return corrupt;
    }
    const method = buffer.readUInt16LE(position + 10);
    const compressedSize = buffer.readUInt32LE(position + 20);
    const declaredSize = buffer.readUInt32LE(position + 24);
    const localOffset = buffer.readUInt32LE(position + 42);
    position +=
      46 +
      buffer.readUInt16LE(position + 28) +
      buffer.readUInt16LE(position + 30) +
      buffer.readUInt16LE(position + 32);

    const remaining = limits.maxUncompressedBytes - total;
    if (declaredSize > remaining) return tooLarge;
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
      return corrupt;
    }
    const start =
      localOffset +
      30 +
      buffer.readUInt16LE(localOffset + 26) +
      buffer.readUInt16LE(localOffset + 28);
    const end = start + compressedSize;
    if (end > buffer.length) return corrupt;

    if (method === STORED) {
      total += compressedSize;
    } else if (method === DEFLATED) {
      try {
        total += inflateRawSync(buffer.subarray(start, end), {
          maxOutputLength: Math.max(1, remaining),
        }).length;
      } catch (error) {
        return isOutputTooLarge(error) ? tooLarge : corrupt;
      }
    } else {
      return corrupt;
    }
    if (total > limits.maxUncompressedBytes) return tooLarge;
  }
  return { ok: true, entries, uncompressedBytes: total };
}
