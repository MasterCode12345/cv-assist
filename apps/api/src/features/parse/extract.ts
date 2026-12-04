import { countJunkCharacters, type ParseFileKind } from '@cv-assist/cv-schema';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { AppError } from '../../lib/errors.js';
import { MEDIA_TYPES } from './file-type.js';
import { checkZipSize } from './zip-guard.js';

/*
 * Lấy lớp chữ gốc của file (để kiểm tra chéo kết quả của model) và chuẩn bị nội dung gửi model.
 * Mọi thứ diễn ra trong bộ nhớ: không ghi file tạm, không log nội dung.
 * - PDF: unpdf (pdf.js bản serverless) lấy chữ và số trang; model nhận nguyên file PDF.
 * - DOCX: mammoth → HTML (bỏ ảnh) gửi model, giữ bảng và gạch đầu dòng; text thô để đối chiếu.
 * - TXT: đọc thẳng.
 * - PNG/JPEG: không có lớp chữ; model nhận nguyên ảnh.
 */

export type ModelInput =
  | { type: 'file'; data: Uint8Array; mediaType: string }
  | { type: 'text'; format: 'html' | 'text'; text: string };

export interface ExtractedDocument {
  kind: ParseFileKind;
  /** Lớp chữ gốc ('' khi không có). */
  textLayer: string;
  /** Có đủ chữ để đối chiếu (ảnh chụp, PDF scan: false). */
  hasTextLayer: boolean;
  /** Số trang (PDF) hoặc null. */
  pages: number | null;
  /** DOCX có ảnh nhúng (thường là ảnh đại diện). */
  hasImages: boolean;
  modelInput: ModelInput;
}

/** Giới hạn chữ gửi cho model với DOCX/TXT (khoảng 10 trang CV). */
export const MAX_TEXT_INPUT_CHARS = 60_000;
/** Lớp chữ có ít hơn chừng này chữ cái thì coi như không có (PDF scan). */
const MIN_TEXT_LAYER_LETTERS = 80;

const letterCount = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

/** Lớp chữ dùng được để đối chiếu: đủ chữ cái và không phải toàn ký tự rác (font hỏng). */
function usableTextLayer(text: string): boolean {
  const letters = letterCount(text);
  return letters >= MIN_TEXT_LAYER_LETTERS && countJunkCharacters(text) < letters * 0.3;
}

function tooLong(): AppError {
  return new AppError(
    'INPUT_TOO_LONG',
    'CV quá dài để phân tích. Hãy rút gọn CV (khoảng 1–3 trang) rồi tải lên lại.',
  );
}

async function extractPdf(buffer: Buffer, maxPages: number): Promise<ExtractedDocument> {
  let pdf;
  try {
    // Bản sao: pdf.js có thể chuyển (detach) bộ nhớ của mảng truyền vào, còn `buffer` gửi cho model
    pdf = await getDocumentProxy(new Uint8Array(buffer), { verbosity: 0 });
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new AppError(
        'FILE_UNREADABLE',
        'File PDF đang đặt mật khẩu. Hãy bỏ mật khẩu (hoặc in lại ra PDF) rồi tải lên lại.',
        { reason: 'password' },
      );
    }
    throw new AppError('FILE_UNREADABLE', 'Không đọc được file PDF (file có thể bị hỏng).', {
      reason: 'corrupt',
    });
  }
  try {
    const pages = pdf.numPages;
    if (pages > maxPages) {
      throw new AppError(
        'TOO_MANY_PAGES',
        `CV dài ${pages} trang, vượt quá ${maxPages} trang cho phép. Hãy rút gọn CV rồi tải lên lại.`,
        { pages, maxPages },
      );
    }
    const { text } = await extractText(pdf, { mergePages: true });
    return {
      kind: 'pdf',
      textLayer: text,
      hasTextLayer: usableTextLayer(text),
      pages,
      hasImages: false,
      modelInput: { type: 'file', data: new Uint8Array(buffer), mediaType: MEDIA_TYPES.pdf },
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('FILE_UNREADABLE', 'Không đọc được nội dung file PDF.', { reason: 'text' });
  } finally {
    await pdf.loadingTask.destroy().catch(() => undefined);
  }
}

async function extractDocx(buffer: Buffer): Promise<ExtractedDocument> {
  // Chặn zip bomb trước khi mammoth giải nén toàn bộ file vào bộ nhớ
  const zip = checkZipSize(buffer);
  if (!zip.ok) {
    if (zip.reason === 'too-large') throw tooLong();
    throw new AppError('FILE_UNREADABLE', 'Không đọc được file DOCX (file có thể bị hỏng).', {
      reason: 'corrupt',
    });
  }
  let imageCount = 0;
  let html: string;
  let raw: string;
  try {
    const converted = await mammoth.convertToHtml(
      { buffer },
      {
        // Không gửi ảnh cho model: ảnh đại diện không bóc tách, người dùng tải lại
        convertImage: mammoth.images.imgElement(() => {
          imageCount++;
          return Promise.resolve({ src: '' });
        }),
      },
    );
    html = converted.value.replace(/<img\b[^>]*>/gi, '');
    raw = (await mammoth.extractRawText({ buffer })).value;
  } catch {
    throw new AppError('FILE_UNREADABLE', 'Không đọc được file DOCX (file có thể bị hỏng).', {
      reason: 'corrupt',
    });
  }
  if (html.length > MAX_TEXT_INPUT_CHARS) throw tooLong();
  if (letterCount(raw) < 20) {
    throw new AppError('FILE_UNREADABLE', 'File DOCX gần như không có chữ.', { reason: 'empty' });
  }
  return {
    kind: 'docx',
    textLayer: raw,
    hasTextLayer: true,
    pages: null,
    hasImages: imageCount > 0,
    modelInput: { type: 'text', format: 'html', text: html },
  };
}

function extractTxt(text: string): ExtractedDocument {
  const clean = text.replace(/^\uFEFF/, '');
  if (clean.length > MAX_TEXT_INPUT_CHARS) throw tooLong();
  if (letterCount(clean) < 20) {
    throw new AppError('FILE_UNREADABLE', 'File chữ gần như không có nội dung.', {
      reason: 'empty',
    });
  }
  return {
    kind: 'txt',
    textLayer: clean,
    hasTextLayer: true,
    pages: null,
    hasImages: false,
    modelInput: { type: 'text', format: 'text', text: clean },
  };
}

export interface ExtractOptions {
  maxPages: number;
  /** Nội dung đã giải mã khi file là TXT (từ bước nhận diện loại file). */
  text?: string;
}

export async function extractDocument(
  buffer: Buffer,
  kind: ParseFileKind,
  options: ExtractOptions,
): Promise<ExtractedDocument> {
  switch (kind) {
    case 'pdf':
      return extractPdf(buffer, options.maxPages);
    case 'docx':
      return extractDocx(buffer);
    case 'txt':
      return extractTxt(options.text ?? buffer.toString('utf8'));
    case 'png':
    case 'jpeg':
      return {
        kind,
        textLayer: '',
        hasTextLayer: false,
        pages: null,
        hasImages: true,
        modelInput: { type: 'file', data: new Uint8Array(buffer), mediaType: MEDIA_TYPES[kind] },
      };
  }
}
