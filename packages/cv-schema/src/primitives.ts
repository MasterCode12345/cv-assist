import { z } from 'zod';
import { LIMITS } from './limits.js';

/** Id của phần tử trong mảng (UUID do client tạo). */
export const IdSchema = z.string().min(1).max(LIMITS.id);

/** Chuỗi được phép rỗng (người dùng đang soạn dở), mặc định ''. */
export const text = (max: number) => z.string().max(max).default('');

/** Chuỗi bắt buộc có nội dung (dùng cho chip kỹ năng, sở thích). */
export const requiredText = (max: number) => z.string().trim().min(1).max(max);

const PARTIAL_DATE_RE = /^(?:\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?)?$/;
const FULL_DATE_RE = /^(?:\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))?$/;

/** Ngày không đầy đủ: "YYYY", "YYYY-MM" hoặc "YYYY-MM-DD"; '' nghĩa là chưa nhập. */
export const PartialDateSchema = z
  .string()
  .regex(PARTIAL_DATE_RE, 'Ngày phải có dạng YYYY, YYYY-MM hoặc YYYY-MM-DD')
  .default('');

/** Ngày đầy đủ "YYYY-MM-DD" (ngày sinh); '' nghĩa là chưa nhập. */
export const FullDateSchema = z
  .string()
  .regex(FULL_DATE_RE, 'Ngày phải có dạng YYYY-MM-DD')
  .default('');

/** Danh sách gạch đầu dòng. */
export const HighlightsSchema = z
  .array(z.string().max(LIMITS.highlight))
  .max(LIMITS.highlightsPerItem)
  .default([]);
