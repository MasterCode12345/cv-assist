import { z } from 'zod';
import { CvSchema } from '../cv.js';
import { LANGUAGES } from '../enums.js';
import { FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';

/*
 * POST /api/cv-ai/parse: bóc tách CV có sẵn (multipart: file + consent=true).
 * Kết quả KHÔNG tự ghi vào CV: bên gọi hiện màn xem lại, người dùng chọn Ghi đè / Gộp / Bỏ qua
 * từng mục rồi mới áp dụng (applyParsedCv).
 */

export const PARSE_LIMITS = {
  /** Dung lượng tối đa của file (5 MB). */
  maxFileBytes: 5 * 1024 * 1024,
} as const;

/** Định dạng nhận: PDF, DOCX, TXT, PNG, JPG. Loại thật xác định bằng magic bytes, không theo đuôi file. */
export const PARSE_FILE_KINDS = ['pdf', 'docx', 'txt', 'png', 'jpeg'] as const;
export type ParseFileKind = (typeof PARSE_FILE_KINDS)[number];

/** Giá trị cho thuộc tính accept của <input type="file">. */
export const PARSE_ACCEPT =
  '.pdf,.docx,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg';

const SAVE_AS_HINT = 'Hãy mở CV và lưu lại thành DOCX hoặc PDF rồi tải lên lại.';
const MAX_MB = Math.round(PARSE_LIMITS.maxFileBytes / 1024 / 1024);

/**
 * Câu tiếng Việt cho lỗi file, dùng chung cho kiểm tra phía trình duyệt (theo tên + dung lượng)
 * và phía máy chủ (theo magic bytes), để người dùng thấy cùng một câu.
 */
export const PARSE_FILE_MESSAGES = {
  tooLarge: `File vượt quá ${MAX_MB} MB. Hãy xuất lại PDF nhẹ hơn hoặc giảm dung lượng ảnh rồi tải lên lại.`,
  empty: 'File rỗng. Hãy chọn lại file CV.',
  doc: `File Word đời cũ (.doc) chưa được hỗ trợ. ${SAVE_AS_HINT}`,
  rtf: `File RTF chưa được hỗ trợ. ${SAVE_AS_HINT}`,
  odt: `File OpenDocument (.odt) chưa được hỗ trợ. ${SAVE_AS_HINT}`,
  office: `Đây không phải file Word (DOCX). ${SAVE_AS_HINT}`,
  image:
    'Ảnh HEIC, WebP hoặc GIF chưa được hỗ trợ. Hãy lưu ảnh dưới dạng JPG hoặc PNG (hoặc chụp màn hình) rồi tải lên lại.',
  text: 'File chữ phải được lưu với bảng mã UTF-8. Hãy lưu lại CV thành DOCX hoặc PDF rồi tải lên lại.',
  unknown: `Chỉ hỗ trợ file PDF, DOCX, TXT, PNG hoặc JPG. ${SAVE_AS_HINT}`,
} as const;
export type ParseFileProblem = keyof typeof PARSE_FILE_MESSAGES;

const EXTENSION_PROBLEMS: Record<string, ParseFileProblem | null> = {
  pdf: null,
  docx: null,
  txt: null,
  png: null,
  jpg: null,
  jpeg: null,
  doc: 'doc',
  dot: 'doc',
  rtf: 'rtf',
  odt: 'odt',
  pages: 'office',
  xls: 'office',
  xlsx: 'office',
  ppt: 'office',
  pptx: 'office',
  heic: 'image',
  heif: 'image',
  webp: 'image',
  gif: 'image',
};

/**
 * Kiểm tra nhanh phía trình duyệt trước khi tải lên (theo đuôi file và dung lượng).
 * Trả câu lỗi tiếng Việt, hoặc null nếu file có thể gửi. Máy chủ vẫn kiểm tra lại loại file thật.
 */
export function checkParseFile(file: { name: string; size: number }): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? '';
  const problem = extension in EXTENSION_PROBLEMS ? EXTENSION_PROBLEMS[extension] : 'unknown';
  if (problem) return PARSE_FILE_MESSAGES[problem];
  if (file.size === 0) return PARSE_FILE_MESSAGES.empty;
  if (file.size > PARSE_LIMITS.maxFileBytes) return PARSE_FILE_MESSAGES.tooLarge;
  return null;
}

/** Tên trường trong multipart. */
export const PARSE_FORM_FIELDS = { file: 'file', consent: 'consent' } as const;

export const PARSE_WARNING_CODES = [
  /** Ảnh chụp hoặc PDF scan: không có lớp chữ để đối chiếu. */
  'NO_TEXT_LAYER',
  /** Email model đọc ra không có trong file: để trống. */
  'EMAIL_MISMATCH',
  /** SĐT model đọc ra không có trong file: để trống. */
  'PHONE_MISMATCH',
  /** Địa chỉ có dấu hiệu bị nhận nhầm (chứa email, tên miền, mẩu chữ không phải địa chỉ…): để trống. */
  'ADDRESS_SUSPICIOUS',
  /** Họ tên không tìm thấy trong file. */
  'NAME_NOT_FOUND',
  /** Mục tiêu nghề nghiệp không khớp nội dung file (có thể do model tự viết): để trống. */
  'SUMMARY_NOT_FOUND',
  /** Không đọc được một mốc thời gian: để trống. */
  'DATE_UNREADABLE',
  /** Ngày sinh không đủ ngày/tháng/năm: để trống. */
  'BIRTHDATE_INCOMPLETE',
  /** CV có ảnh đại diện: không bóc tách, người dùng tải lại. */
  'PHOTO_NOT_IMPORTED',
  /** Có mục vượt số lượng tối đa: bỏ phần thừa. */
  'ITEMS_TRUNCATED',
  /** Có giá trị không hợp lệ bị bỏ. */
  'FIELD_DROPPED',
] as const;
export type ParseWarningCode = (typeof PARSE_WARNING_CODES)[number];

export const ParseWarningSchema = z.object({
  code: z.enum(PARSE_WARNING_CODES),
  /** Câu tiếng Việt hiển thị được cho người dùng. */
  message: z.string(),
  /** Đường dẫn trường liên quan, ví dụ "basics.location.address", "work.0.startDate". */
  field: z.string().optional(),
});
export type ParseWarning = z.output<typeof ParseWarningSchema>;

export const UncertainFieldSchema = z
  .object({
    field: z
      .string()
      .meta({ description: 'Đường dẫn trường, ví dụ "basics.email", "work.1.name".' }),
    reason: z.string().meta({ description: 'Lý do (tiếng Việt), hiện cạnh trường ở màn xem lại.' }),
    /** Giá trị model đọc ra (đã làm sạch). */
    value: z.string(),
    /**
     * true: giá trị đã nằm trong `cv` (chỉ tô vàng để người dùng kiểm tra).
     * false: giá trị bị giữ lại, KHÔNG có trong `cv`; người dùng phải tự tick "Vẫn dùng" ở màn xem lại.
     */
    applied: z.boolean(),
  })
  .meta({ id: 'UncertainField' });
export type UncertainField = z.output<typeof UncertainFieldSchema>;

export const ParseSourceSchema = z.object({
  /** Loại file thật (theo magic bytes). */
  kind: z.enum(PARSE_FILE_KINDS),
  /** Số trang (PDF); null với loại khác. */
  pages: z.number().int().positive().nullable(),
  /** Có lớp chữ để đối chiếu hay không (ảnh chụp, PDF scan: false). */
  hasTextLayer: z.boolean(),
});
export type ParseSource = z.output<typeof ParseSourceSchema>;

export const ParseResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    cv: CvSchema.meta({
      description:
        'CV bóc tách được, đã làm sạch và kiểm tra chéo. `language` = ngôn ngữ nhận diện được. Không có ảnh đại diện.',
    }),
    detectedLanguage: z.enum(LANGUAGES),
    warnings: z.array(ParseWarningSchema),
    uncertainFields: z.array(UncertainFieldSchema),
    source: ParseSourceSchema,
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'ParseResponse' });
export type ParseResponse = z.output<typeof ParseResponseSchema>;
