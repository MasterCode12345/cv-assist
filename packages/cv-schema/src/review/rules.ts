import type { ReviewCheckId } from '../api/review.js';

/*
 * Trọng số và ngưỡng của bộ chấm điểm CV (chỉ bằng code).
 * Tổng mọi trọng số = 100 (có test kiểm tra). Điểm = trọng số các mục ĐẠT / trọng số các mục
 * ĐANG ÁP DỤNG × 100, làm tròn. Mục chưa có gì để kiểm (CV mới, chưa có gạch đầu dòng, chưa có
 * liên hệ…) không áp dụng: không tính vào điểm, không bị coi là trượt.
 * Không mục nào dùng tuổi, ngày sinh, giới tính hay ảnh.
 *
 * | Nhóm                    | Mục                                              | Điểm |
 * |-------------------------|--------------------------------------------------|------|
 * | Đủ các mục chính (36)   | họ tên 6 · email/SĐT 6 · mục tiêu 6 · kinh nghiệm |      |
 * |                         | hoặc dự án 8 · học vấn 5 · kỹ năng 5              |  36  |
 * | Liên hệ hợp lệ          | email và SĐT đúng định dạng                       |   6  |
 * | Mục tiêu nghề nghiệp    | 2–4 câu                                           |   6  |
 * | Gạch đầu dòng (22)      | mở đầu bằng động từ 10 · có số liệu 8 · gọn 4     |  22  |
 * | Ngày tháng              | nhất quán                                         |   8  |
 * | Chữ (17)                | hết placeholder 8 · không ký tự lỗi 4 · đúng      |      |
 * |                         | ngôn ngữ CV 5                                     |  17  |
 * | Độ dài                  | khoảng 1–2 trang                                  |   5  |
 */
export const REVIEW_WEIGHTS: Record<ReviewCheckId, number> = {
  'sections.name': 6,
  'sections.contact': 6,
  'sections.summary': 6,
  'sections.experience': 8,
  'sections.education': 5,
  'sections.skills': 5,
  'contact.valid': 6,
  'summary.length': 6,
  'bullets.actionVerb': 10,
  'bullets.metrics': 8,
  'bullets.length': 4,
  'dates.consistent': 8,
  'text.placeholders': 8,
  'text.clean': 4,
  'text.language': 5,
  'length.total': 5,
};

/** Tên mục kiểm tra hiển thị cho người dùng. */
export const REVIEW_CHECK_LABELS: Record<ReviewCheckId, string> = {
  'sections.name': 'Có họ tên',
  'sections.contact': 'Có email hoặc số điện thoại',
  'sections.summary': 'Có mục tiêu nghề nghiệp',
  'sections.experience': 'Có kinh nghiệm làm việc hoặc dự án',
  'sections.education': 'Có học vấn',
  'sections.skills': 'Có đủ kỹ năng',
  'contact.valid': 'Email và số điện thoại hợp lệ',
  'summary.length': 'Mục tiêu nghề nghiệp dài vừa phải (2–4 câu)',
  'bullets.actionVerb': 'Gạch đầu dòng mở đầu bằng động từ',
  'bullets.metrics': 'Gạch đầu dòng có số liệu',
  'bullets.length': 'Gạch đầu dòng gọn và đủ ý',
  'dates.consistent': 'Ngày tháng nhất quán',
  'text.placeholders': 'Không còn chỗ [ ] cần điền',
  'text.clean': 'Không có ký tự lỗi',
  'text.language': 'Nội dung đúng ngôn ngữ CV',
  'length.total': 'Độ dài khoảng 1–2 trang',
};

export const REVIEW_THRESHOLDS = {
  /** Số kỹ năng tối thiểu. */
  minSkills: 5,
  /** Mục tiêu nghề nghiệp: số câu và số từ. */
  summarySentences: { min: 2, max: 4 },
  summaryWords: { min: 20, max: 130 },
  /** Tỉ lệ gạch đầu dòng mở đầu bằng động từ hành động. */
  actionVerbRatio: 0.7,
  /** Tỉ lệ gạch đầu dòng có số liệu. */
  metricsRatio: 0.3,
  /** Một gạch đầu dòng tối đa bao nhiêu ký tự (khoảng 1–2 dòng). */
  bulletMaxChars: 220,
  /** Mỗi kinh nghiệm làm việc nên có ít nhất bấy nhiêu gạch đầu dòng. */
  minBulletsPerJob: 2,
  /** Độ dài ước tính (trang A4): dưới nửa trang là quá ngắn, quá 2 trang là quá dài. */
  pages: { min: 0.5, max: 2 },
  /** Số việc cần sửa liệt kê tối đa cho mỗi mục (phần còn lại gộp thành "và N chỗ khác"). */
  maxIssuesPerCheck: 8,
} as const;
