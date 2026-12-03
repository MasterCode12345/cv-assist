import { CvSchema, type Cv } from './cv.js';

/*
 * CV mẫu HOÀN TOÀN HƯ CẤU, dùng cho bản demo và test.
 * Email dùng tên miền dành riêng example.com; số điện thoại chỉ để minh họa.
 */

export const SAMPLE_CV_VI: Cv = CvSchema.parse({
  language: 'vi',
  template: 'modern',
  target: {
    industry: 'Công nghệ thông tin',
    specialization: 'Lập trình Frontend',
    yearsOfExperience: 3,
  },
  basics: {
    name: 'Nguyễn Minh Anh',
    label: 'Lập trình viên Frontend',
    dateOfBirth: '1999-04-12',
    gender: null,
    email: 'minhanh.nguyen@example.com',
    phone: '+84912000111',
    location: { address: '12 Nguyễn Trãi, Phường Bến Thành', city: 'TP. Hồ Chí Minh' },
    summary:
      'Lập trình viên Frontend với 3 năm kinh nghiệm xây dựng ứng dụng web bằng React và TypeScript. Mong muốn tham gia một đội sản phẩm quy mô lớn để nâng cao chất lượng trải nghiệm người dùng và hiệu năng ứng dụng.',
  },
  work: [
    {
      id: 'sample-vi-work-1',
      name: 'Công ty TNHH Phần mềm Sao Mai',
      position: 'Lập trình viên Frontend',
      location: 'TP. Hồ Chí Minh',
      startDate: '2022-03',
      isCurrent: true,
      highlights: [
        'Xây dựng hệ thống quản lý đơn hàng bằng React, TypeScript, phục vụ [số người dùng] người dùng mỗi ngày.',
        'Tối ưu thời gian tải trang chủ từ 4,2 giây xuống 1,8 giây nhờ chia nhỏ bundle và lazy load.',
        'Hướng dẫn 2 thực tập sinh viết test và quy trình review code.',
      ],
    },
    {
      id: 'sample-vi-work-2',
      name: 'Công ty Cổ phần Công nghệ Biển Xanh',
      position: 'Thực tập sinh Frontend',
      location: 'TP. Hồ Chí Minh',
      startDate: '2021-06',
      endDate: '2022-02',
      highlights: [
        'Phát triển 15 màn hình quản trị bằng Vue 3 theo thiết kế Figma.',
        'Viết unit test cho thư viện component nội bộ, nâng độ phủ test lên 70%.',
      ],
    },
  ],
  education: [
    {
      id: 'sample-vi-edu-1',
      institution: 'Trường Đại học Công nghệ Thông tin Mẫu',
      area: 'Kỹ thuật phần mềm',
      studyType: 'Cử nhân',
      startDate: '2017-09',
      endDate: '2021-06',
      score: '3.4/4',
    },
  ],
  skills: [
    { id: 'sample-vi-skill-1', name: 'React', category: 'professional' },
    { id: 'sample-vi-skill-2', name: 'TypeScript', category: 'professional' },
    { id: 'sample-vi-skill-3', name: 'Next.js', category: 'professional' },
    { id: 'sample-vi-skill-4', name: 'Kiểm thử với Vitest', category: 'professional' },
    { id: 'sample-vi-skill-5', name: 'Git', category: 'tools' },
    { id: 'sample-vi-skill-6', name: 'Figma', category: 'tools' },
    { id: 'sample-vi-skill-7', name: 'Làm việc nhóm', category: 'soft' },
    { id: 'sample-vi-skill-8', name: 'Giao tiếp', category: 'soft' },
  ],
  languages: [
    {
      id: 'sample-vi-lang-1',
      language: 'Tiếng Anh',
      fluency: 'intermediate',
      certificate: 'TOEIC 750',
    },
    { id: 'sample-vi-lang-2', language: 'Tiếng Nhật', fluency: 'basic', certificate: 'JLPT N4' },
  ],
  certificates: [
    {
      id: 'sample-vi-cert-1',
      name: 'Chứng chỉ Lập trình Web nâng cao (mẫu)',
      issuer: 'Trung tâm Đào tạo Mẫu',
      date: '2023-05',
    },
  ],
  awards: [
    {
      id: 'sample-vi-award-1',
      title: 'Nhân viên xuất sắc quý 4/2023',
      awarder: 'Công ty TNHH Phần mềm Sao Mai',
      date: '2024-01',
    },
  ],
  projects: [
    {
      id: 'sample-vi-project-1',
      name: 'Ứng dụng đặt lịch khám (dự án cá nhân)',
      role: 'Phát triển toàn bộ',
      startDate: '2023-01',
      endDate: '2023-04',
      description: 'Ứng dụng web giúp người dùng đặt lịch khám tại phòng khám tư.',
      highlights: ['Thiết kế giao diện responsive và tích hợp lịch theo thời gian thực.'],
      keywords: ['Next.js', 'Tailwind CSS', 'PostgreSQL'],
    },
  ],
  activities: [
    {
      id: 'sample-vi-activity-1',
      organization: 'Câu lạc bộ Lập trình Mẫu',
      position: 'Trưởng ban chuyên môn',
      startDate: '2019-09',
      endDate: '2021-06',
      summary: 'Tổ chức 6 buổi workshop về phát triển web cho sinh viên năm nhất.',
    },
  ],
  interests: [
    { id: 'sample-vi-interest-1', name: 'Đọc sách' },
    { id: 'sample-vi-interest-2', name: 'Chạy bộ' },
  ],
});

export const SAMPLE_CV_EN: Cv = CvSchema.parse({
  language: 'en',
  template: 'professional',
  target: {
    industry: 'Công nghệ thông tin',
    specialization: 'Phân tích dữ liệu',
    yearsOfExperience: 4,
  },
  basics: {
    name: 'Tran Thu Ha',
    label: 'Data Analyst',
    email: 'thuha.tran@example.com',
    phone: '+84987000222',
    location: { address: '45 Kim Ma Street, Ba Dinh District', city: 'Hanoi' },
    summary:
      'Data analyst with 4 years of experience turning sales and operations data into dashboards and recommendations. Looking to help a product team make faster, evidence-based decisions.',
  },
  work: [
    {
      id: 'sample-en-work-1',
      name: 'Sample Retail Group',
      position: 'Data Analyst',
      location: 'Hanoi',
      startDate: '2021-08',
      isCurrent: true,
      highlights: [
        'Built 12 Power BI dashboards used weekly by regional sales managers.',
        'Automated the monthly revenue report with Python, saving [X hours] per month.',
        'Identified slow-moving stock that reduced warehouse costs by 8%.',
      ],
    },
  ],
  education: [
    {
      id: 'sample-en-edu-1',
      institution: 'Sample University of Economics',
      area: 'Business Information Systems',
      studyType: 'Bachelor',
      startDate: '2016-09',
      endDate: '2020-06',
      score: '3.5/4',
    },
  ],
  skills: [
    { id: 'sample-en-skill-1', name: 'SQL', category: 'professional' },
    { id: 'sample-en-skill-2', name: 'Data visualization', category: 'professional' },
    { id: 'sample-en-skill-3', name: 'Python (pandas)', category: 'tools' },
    { id: 'sample-en-skill-4', name: 'Power BI', category: 'tools' },
    { id: 'sample-en-skill-5', name: 'Stakeholder communication', category: 'soft' },
  ],
  languages: [
    { id: 'sample-en-lang-1', language: 'Vietnamese', fluency: 'native' },
    { id: 'sample-en-lang-2', language: 'English', fluency: 'fluent', certificate: 'IELTS 7.0' },
  ],
  certificates: [
    {
      id: 'sample-en-cert-1',
      name: 'Sample Data Analytics Certificate',
      issuer: 'Sample Academy',
      date: '2022-11',
    },
  ],
  interests: [{ id: 'sample-en-interest-1', name: 'Photography' }],
});
