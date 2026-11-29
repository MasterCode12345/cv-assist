/*
 * Danh mục tĩnh cho màn "AI hỗ trợ tạo CV" (Q8: tự soạn khi chưa có danh mục của vnejob).
 * Khi tích hợp, vnejob dùng danh mục của họ; API chỉ nhận chuỗi ngành và chuyên môn.
 */

export interface Industry {
  name: string;
  specializations: readonly string[];
}

export const INDUSTRIES: readonly Industry[] = [
  {
    name: 'Công nghệ thông tin',
    specializations: [
      'Lập trình Frontend',
      'Lập trình Backend',
      'Lập trình Fullstack',
      'Lập trình Mobile',
      'Kiểm thử phần mềm (QA/QC)',
      'DevOps',
      'Phân tích dữ liệu',
      'Quản trị hệ thống',
    ],
  },
  {
    name: 'Kế toán – Kiểm toán',
    specializations: [
      'Kế toán tổng hợp',
      'Kế toán thuế',
      'Kế toán công nợ',
      'Kiểm toán nội bộ',
      'Kiểm toán độc lập',
    ],
  },
  {
    name: 'Tài chính – Ngân hàng',
    specializations: [
      'Giao dịch viên',
      'Chuyên viên tín dụng',
      'Phân tích tài chính',
      'Quản lý rủi ro',
      'Tư vấn đầu tư',
    ],
  },
  {
    name: 'Marketing – Truyền thông',
    specializations: [
      'Digital Marketing',
      'Content Marketing',
      'SEO',
      'Quản lý thương hiệu',
      'PR – Truyền thông',
      'Performance Marketing',
    ],
  },
  {
    name: 'Kinh doanh – Bán hàng',
    specializations: [
      'Nhân viên kinh doanh',
      'Kinh doanh B2B',
      'Chăm sóc khách hàng',
      'Quản lý khu vực',
      'Telesales',
    ],
  },
  {
    name: 'Nhân sự',
    specializations: [
      'Tuyển dụng',
      'Lương thưởng – Phúc lợi (C&B)',
      'Đào tạo – Phát triển',
      'Hành chính nhân sự',
      'HR Business Partner',
    ],
  },
  {
    name: 'Thiết kế – Sáng tạo',
    specializations: [
      'Thiết kế đồ họa',
      'Thiết kế UI/UX',
      'Thiết kế nội thất',
      'Dựng phim – Motion',
      'Nhiếp ảnh',
    ],
  },
  {
    name: 'Giáo dục – Đào tạo',
    specializations: [
      'Giáo viên tiếng Anh',
      'Giáo viên mầm non',
      'Giảng viên',
      'Trợ giảng',
      'Tư vấn tuyển sinh',
    ],
  },
  {
    name: 'Y tế – Dược',
    specializations: [
      'Điều dưỡng',
      'Dược sĩ',
      'Trình dược viên',
      'Kỹ thuật viên xét nghiệm',
      'Bác sĩ đa khoa',
    ],
  },
  {
    name: 'Sản xuất – Kỹ thuật',
    specializations: [
      'Kỹ sư cơ khí',
      'Kỹ sư điện',
      'Quản lý sản xuất',
      'QA/QC sản xuất',
      'Bảo trì – Bảo dưỡng',
    ],
  },
  {
    name: 'Logistics – Chuỗi cung ứng',
    specializations: ['Xuất nhập khẩu', 'Mua hàng', 'Quản lý kho', 'Điều phối vận tải', 'Chứng từ'],
  },
  {
    name: 'Xây dựng – Bất động sản',
    specializations: [
      'Kỹ sư xây dựng',
      'Giám sát công trình',
      'Dự toán',
      'Kiến trúc sư',
      'Môi giới bất động sản',
    ],
  },
];

/** Lựa chọn "Năm kinh nghiệm"; `value` là số năm đại diện lưu vào cv.target. */
export const YEARS_OPTIONS = [
  { id: 'none', label: 'Chưa có kinh nghiệm', value: 0 },
  { id: 'lt1', label: 'Dưới 1 năm', value: 0.5 },
  { id: '1-2', label: '1–2 năm', value: 1 },
  { id: '3-5', label: '3–5 năm', value: 3 },
  { id: '6-10', label: '6–10 năm', value: 6 },
  { id: 'gt10', label: 'Trên 10 năm', value: 11 },
] as const;
export type YearsOptionId = (typeof YEARS_OPTIONS)[number]['id'];

export function yearsLabel(value: number | null): string | null {
  if (value === null) return null;
  const option = [...YEARS_OPTIONS].reverse().find((o) => value >= o.value);
  return option?.label ?? null;
}
