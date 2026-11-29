/**
 * Giới hạn độ dài và số phần tử. Dùng cho cả validate ở API lẫn maxLength của form,
 * để hai phía luôn khớp nhau.
 */
export const LIMITS = {
  id: 64,
  shortText: 100,
  mediumText: 150,
  address: 200,
  city: 100,
  email: 254,
  phone: 30,
  url: 300,
  score: 30,
  credentialId: 100,
  summary: 2000,
  description: 3000,
  highlight: 300,
  highlightsPerItem: 15,
  skillName: 80,
  keyword: 50,
  keywordsPerItem: 20,
  /** Ảnh đại diện dạng data URL (khoảng 300 KB sau khi mã hóa base64). */
  imageDataUrl: 400_000,
  yearsOfExperienceMax: 50,
  items: {
    profiles: 10,
    work: 20,
    education: 10,
    skills: 100,
    certificates: 30,
    awards: 30,
    projects: 20,
    activities: 20,
    interests: 20,
  },
} as const;
