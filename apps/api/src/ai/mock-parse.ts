import type { ParsedCvLlm } from '../prompts/parse.prompt.js';

/*
 * Kết quả GIẢ của /parse cho provider mock: nội dung của fixture vi-2cot-marketing.pdf, CỐ Ý mang
 * đúng ba lỗi đã gặp với model thật để thấy lớp xử lý bằng code hoạt động trên giao diện:
 * - lỗi a: địa chỉ "Sanitizer and gmail.com" (ghép nhầm mẩu chữ cột bên cạnh và tên miền email);
 * - lỗi b: icon font (ký tự vùng Private Use U+F0xx) và "▯" lẫn trong email, SĐT, kỹ năng, gạch đầu dòng;
 * - lỗi c: mục tiêu nghề nghiệp và gạch đầu dòng bị xuống dòng giữa câu.
 * Upload đúng file vi-2cot-marketing.pdf thì họ tên/email/SĐT khớp lớp chữ; file khác sẽ bị đánh dấu "chưa chắc".
 */
export const MOCK_PARSED_CV: ParsedCvLlm = {
  detectedLanguage: 'vi',
  photoPresent: true,
  basics: {
    name: 'LÊ THỊ MAI',
    label: 'Chuyên viên Digital Marketing',
    email: ' lethimai.marketing@example.com',
    phone: ' 0912 345 678',
    address: 'Sanitizer and gmail.com',
    city: '',
    dateOfBirth: '14/02/1998',
    gender: 'unknown',
    url: '',
    summary:
      'Chuyên viên Digital Marketing với hơn 3 năm kinh nghiệm triển khai quảng cáo\nđa kênh cho ngành hàng mỹ phẩm và tiêu dùng nhanh. Mong muốn phát triển lên\nvị trí trưởng nhóm performance marketing trong 2 năm tới.',
    profiles: [{ network: 'LinkedIn', url: ' linkedin.com/in/lethimai-demo' }],
  },
  work: [
    {
      company: 'Công ty TNHH Mỹ phẩm Thanh Lam',
      position: 'Chuyên viên Digital Marketing',
      location: '',
      startDate: 'T3/2022',
      endDate: 'Hiện tại',
      summary: '',
      highlights: [
        ' Quản lý ngân sách quảng cáo Facebook và Google khoảng 150 triệu đồng mỗi\ntháng.',
        '▯ Lên kế hoạch ra mắt dòng Hand Sanitizer and Body Mist, đạt 1.200 đơn trong\ntháng đầu.',
        ' Phối hợp với đội thiết kế làm 20 bộ nội dung mỗi tháng.',
      ],
    },
    {
      company: 'Công ty Cổ phần Thực phẩm Hương Quê',
      position: 'Nhân viên Marketing',
      location: '',
      startDate: '06/2020',
      endDate: '02/2022',
      summary: '',
      highlights: [
        ' Viết bài chuẩn SEO cho website, tăng lượt truy cập tự nhiên 40% sau 6 tháng.',
        ' Quản lý fanpage và trả lời tin nhắn khách hàng.',
      ],
    },
  ],
  education: [
    {
      institution: 'Trường Đại học Thương mại',
      area: 'Marketing',
      studyType: 'Cử nhân',
      startDate: '2016',
      endDate: '2020',
      score: '3.2/4',
      summary: '',
    },
  ],
  skills: [
    { name: ' Facebook Ads', category: 'tools' },
    { name: ' Google Ads', category: 'tools' },
    { name: ' SEO On-page', category: 'professional' },
    { name: '▯ Google Analytics 4', category: 'tools' },
    { name: ' Canva', category: 'tools' },
    { name: 'CapCut', category: 'tools' },
    { name: ' Làm việc nhóm', category: 'soft' },
  ],
  languages: [{ language: 'Tiếng Anh', fluency: 'unknown', certificate: 'TOEIC 750' }],
  certificates: [
    { name: 'Google Ads Search Certification', issuer: 'Google', date: '2023', credentialId: '' },
  ],
  awards: [],
  projects: [],
  activities: [],
  interests: ['Chạy bộ', 'đọc sách'],
  uncertainFields: [],
};
