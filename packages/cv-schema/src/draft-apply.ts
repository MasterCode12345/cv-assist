import type { Cv, LanguageItem } from './cv.js';
import type { Language, SkillCategory } from './enums.js';
import { createListItem } from './factory.js';
import { LIMITS } from './limits.js';

/*
 * Áp các gợi ý người dùng đã chọn ở bước /draft vào CV (dùng chung cho bản demo và vnejob).
 * Chứng chỉ ngoại ngữ (IELTS, TOEIC, JLPT…) được đưa vào mục Ngoại ngữ (trường certificate),
 * không vào mục Chứng chỉ, để không nhập trùng hai nơi.
 */

interface LanguageOfCertificate {
  /** Tên ngoại ngữ theo ngôn ngữ của CV. */
  name: Record<Language, string>;
  /** Các cách người dùng hay ghi tên ngoại ngữ này (đã bỏ "tiếng", viết thường). */
  aliases: readonly string[];
}

const LANGUAGE_CERTIFICATES: ReadonlyArray<{ pattern: RegExp; language: LanguageOfCertificate }> = [
  {
    pattern:
      /\b(?:IELTS|TOEIC|TOEFL|VSTEP|PTE|Linguaskill|Aptis|Duolingo English Test|Cambridge English|Cambridge (?:KET|PET|FCE|CAE|CPE|A2|B1|B2|C1|C2))\b/i,
    language: { name: { vi: 'Tiếng Anh', en: 'English' }, aliases: ['anh', 'english'] },
  },
  {
    pattern: /\b(?:JLPT|NAT-TEST|J-TEST|TOP J)\b/i,
    language: { name: { vi: 'Tiếng Nhật', en: 'Japanese' }, aliases: ['nhật', 'japanese'] },
  },
  {
    pattern: /\b(?:HSKK?|TOCFL)\b/i,
    language: {
      name: { vi: 'Tiếng Trung', en: 'Chinese' },
      aliases: ['trung', 'trung quốc', 'hoa', 'chinese', 'mandarin'],
    },
  },
  {
    pattern: /\b(?:TOPIK|KLAT)\b/i,
    language: { name: { vi: 'Tiếng Hàn', en: 'Korean' }, aliases: ['hàn', 'hàn quốc', 'korean'] },
  },
  {
    pattern: /\b(?:DELF|DALF|TCF|TEF)\b/i,
    language: { name: { vi: 'Tiếng Pháp', en: 'French' }, aliases: ['pháp', 'french'] },
  },
  {
    pattern: /\b(?:Goethe|TestDaF|telc Deutsch)\b/i,
    language: { name: { vi: 'Tiếng Đức', en: 'German' }, aliases: ['đức', 'german'] },
  },
  {
    pattern: /\b(?:DELE|SIELE)\b/i,
    language: {
      name: { vi: 'Tiếng Tây Ban Nha', en: 'Spanish' },
      aliases: ['tây ban nha', 'spanish'],
    },
  },
  {
    pattern: /\b(?:TORFL|TRKI)\b/i,
    language: { name: { vi: 'Tiếng Nga', en: 'Russian' }, aliases: ['nga', 'russian'] },
  },
];

const normalizeName = (value: string) =>
  value
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .replace(/^tiếng\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Chứng chỉ ngoại ngữ thì trả tên ngoại ngữ (vi/en); chứng chỉ khác thì null. */
export function languageOfCertificate(certificateName: string): Record<Language, string> | null {
  return LANGUAGE_CERTIFICATES.find((c) => c.pattern.test(certificateName))?.language.name ?? null;
}

/**
 * Ghi một chứng chỉ ngoại ngữ vào mục Ngoại ngữ:
 * - đã có ngoại ngữ đó ("Tiếng Anh", "English", "Anh"…) thì điền vào `certificate` nếu còn trống,
 *   hoặc nối thêm nếu chưa có và còn đủ chỗ;
 * - chưa có thì thêm một dòng mới (trình độ để trống cho người dùng chọn).
 * Không phải chứng chỉ ngoại ngữ thì trả nguyên danh sách.
 */
export function addLanguageCertificate(
  languages: readonly LanguageItem[],
  certificateName: string,
  cvLanguage: Language,
): LanguageItem[] {
  const entry = LANGUAGE_CERTIFICATES.find((c) => c.pattern.test(certificateName))?.language;
  const certificate = certificateName.trim().slice(0, LIMITS.languageCertificate);
  if (!entry || !certificate) return [...languages];

  const index = languages.findIndex((item) => {
    const name = normalizeName(item.language);
    return entry.aliases.includes(name) || name === normalizeName(entry.name[cvLanguage]);
  });
  if (index === -1) {
    if (languages.length >= LIMITS.items.languages) return [...languages];
    return [
      ...languages,
      createListItem('languages', { language: entry.name[cvLanguage], certificate }),
    ];
  }

  const current = languages[index]!;
  const existing = current.certificate.trim();
  let next = existing;
  if (!existing) next = certificate;
  else if (!existing.toLocaleLowerCase('vi').includes(certificate.toLocaleLowerCase('vi'))) {
    const joined = `${existing}, ${certificate}`;
    if (joined.length <= LIMITS.languageCertificate) next = joined;
  }
  if (next === existing) return [...languages];
  return languages.map((item, i) => (i === index ? { ...item, certificate: next } : item));
}

/** Những gì người dùng chọn ở bước gợi ý /draft. */
export interface DraftSelection {
  title?: string;
  summary?: string;
  skills: ReadonlyArray<{ name: string; category: SkillCategory }>;
  certificates: ReadonlyArray<{ name: string; issuer: string }>;
}

const sameSkill = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');

/**
 * Trả CV mới đã áp lựa chọn: chức danh và mục tiêu thay giá trị cũ; kỹ năng thêm (bỏ trùng);
 * chứng chỉ ngoại ngữ vào mục Ngoại ngữ, chứng chỉ khác vào mục Chứng chỉ (bỏ trùng tên).
 */
export function applyDraftSelection(cv: Cv, selection: DraftSelection): Cv {
  let languages = [...cv.languages];
  const certificates = [...cv.certificates];
  for (const cert of selection.certificates) {
    if (languageOfCertificate(cert.name)) {
      languages = addLanguageCertificate(languages, cert.name, cv.language);
    } else if (!certificates.some((own) => sameSkill(own.name, cert.name))) {
      certificates.push(createListItem('certificates', { name: cert.name, issuer: cert.issuer }));
    }
  }

  const skills = [...cv.skills];
  for (const skill of selection.skills) {
    if (!skills.some((own) => sameSkill(own.name, skill.name))) {
      skills.push(createListItem('skills', { name: skill.name, category: skill.category }));
    }
  }

  return {
    ...cv,
    basics: {
      ...cv.basics,
      ...(selection.title ? { label: selection.title } : {}),
      ...(selection.summary ? { summary: selection.summary } : {}),
    },
    skills,
    languages,
    certificates,
  };
}
