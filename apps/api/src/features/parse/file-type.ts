import { PARSE_FILE_MESSAGES, type ParseFileKind } from '@cv-assist/cv-schema';
import { AppError } from '../../lib/errors.js';

/*
 * Xác định loại file THẬT bằng magic bytes (PLAN §4.9). Đuôi file và MIME do trình duyệt gửi
 * không được dùng để quyết định, chỉ để chọn câu thông báo cho dễ hiểu.
 */

export const MEDIA_TYPES: Record<ParseFileKind, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  png: 'image/png',
  jpeg: 'image/jpeg',
};

/** Câu lỗi theo lý do (dùng chung với kiểm tra phía trình duyệt, xem `PARSE_FILE_MESSAGES`). */
export const UNSUPPORTED_MESSAGES = {
  doc: PARSE_FILE_MESSAGES.doc,
  rtf: PARSE_FILE_MESSAGES.rtf,
  odt: PARSE_FILE_MESSAGES.odt,
  office: PARSE_FILE_MESSAGES.office,
  image: PARSE_FILE_MESSAGES.image,
  text: PARSE_FILE_MESSAGES.text,
  unknown: PARSE_FILE_MESSAGES.unknown,
} as const;
export type UnsupportedReason = keyof typeof UNSUPPORTED_MESSAGES;

const startsWith = (buffer: Buffer, bytes: readonly number[], offset = 0) =>
  buffer.length >= offset + bytes.length && bytes.every((b, i) => buffer[offset + i] === b);

const ascii = (buffer: Buffer, text: string, offset = 0) =>
  startsWith(buffer, [...Buffer.from(text, 'latin1')], offset);

/** Tên file trong ZIP nằm ở dạng chữ thường (không nén) trong local header và central directory. */
const zipHas = (buffer: Buffer, name: string) => buffer.includes(Buffer.from(name, 'latin1'));

export type FileKindResult =
  { ok: true; kind: ParseFileKind; text?: string } | { ok: false; reason: UnsupportedReason };

/** Giải mã file chữ: UTF-8 (có/không BOM) hoặc UTF-16 có BOM. Không phải chữ thì null. */
function decodeText(buffer: Buffer): string | null {
  let text: string;
  try {
    if (startsWith(buffer, [0xff, 0xfe])) {
      text = new TextDecoder('utf-16le', { fatal: true }).decode(buffer.subarray(2));
    } else if (startsWith(buffer, [0xfe, 0xff])) {
      text = new TextDecoder('utf-16be', { fatal: true }).decode(buffer.subarray(2));
    } else {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(buffer);
    }
  } catch {
    return null;
  }
  if (text.includes('\u0000')) return null;
  // eslint-disable-next-line no-control-regex -- đếm ký tự điều khiển để nhận ra file nhị phân
  const control = text.match(/[\u0001-\u0008\u000B\u000E-\u001F\u007F]/g)?.length ?? 0;
  if (control > Math.max(2, text.length * 0.005)) return null;
  return text;
}

/**
 * PDF, DOCX, TXT, PNG, JPEG theo nội dung file. Các loại hay gặp nhưng chưa hỗ trợ
 * (.doc, .rtf, .odt, HEIC, WebP…) trả lý do riêng để thông báo gợi ý cách lưu lại.
 */
export function detectFileKind(buffer: Buffer): FileKindResult {
  // PDF: "%PDF-" (cho phép vài byte rác ở đầu như Acrobat chấp nhận)
  const pdfAt = buffer.subarray(0, 1024).indexOf('%PDF-', 0, 'latin1');
  if (pdfAt >= 0) return { ok: true, kind: 'pdf' };
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ok: true, kind: 'png' };
  }
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return { ok: true, kind: 'jpeg' };
  if (startsWith(buffer, [0x50, 0x4b, 0x03, 0x04])) {
    if (zipHas(buffer, 'word/document.xml')) return { ok: true, kind: 'docx' };
    if (zipHas(buffer, 'application/vnd.oasis.opendocument')) return { ok: false, reason: 'odt' };
    if (zipHas(buffer, 'xl/workbook.xml') || zipHas(buffer, 'ppt/presentation.xml')) {
      return { ok: false, reason: 'office' };
    }
    return { ok: false, reason: 'unknown' };
  }
  // Word 97–2003 (.doc) và các file OLE khác
  if (startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return { ok: false, reason: 'doc' };
  }
  if (ascii(buffer, '{\\rtf')) return { ok: false, reason: 'rtf' };
  if (ascii(buffer, 'GIF8') || (ascii(buffer, 'RIFF') && ascii(buffer, 'WEBP', 8))) {
    return { ok: false, reason: 'image' };
  }
  if (
    ascii(buffer, 'ftyp', 4) &&
    /^(heic|heix|hevc|mif1|msf1|avif)$/.test(buffer.toString('latin1', 8, 12))
  ) {
    return { ok: false, reason: 'image' };
  }
  const text = decodeText(buffer);
  if (text !== null) return { ok: true, kind: 'txt', text };
  return { ok: false, reason: 'unknown' };
}

/** Như detectFileKind nhưng ném AppError UNSUPPORTED_FILE (415) với câu gợi ý cách lưu lại. */
export function requireSupportedFile(buffer: Buffer): { kind: ParseFileKind; text?: string } {
  const result = detectFileKind(buffer);
  if (!result.ok) {
    throw new AppError('UNSUPPORTED_FILE', UNSUPPORTED_MESSAGES[result.reason], {
      reason: result.reason,
    });
  }
  return result.text === undefined
    ? { kind: result.kind }
    : { kind: result.kind, text: result.text };
}
