import { z } from 'zod';
import type { Cv } from './cv.js';
import { FLUENCY_LEVELS, LANGUAGES } from './enums.js';
import { LIMITS } from './limits.js';

/*
 * CV rút gọn gửi cho LLM (/summary, phần LLM của /review).
 * KHÔNG có: họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh, website/profile.
 * Mảng và đoạn văn bị cắt ngắn để prompt gọn (model nhỏ làm tốt hơn với ngữ cảnh ngắn).
 */

export const COMPACT_LIMITS = {
  work: 6,
  education: 3,
  projects: 4,
  skills: 30,
  languages: 6,
  certificates: 10,
  awards: 6,
  highlights: 5,
  summary: 600,
} as const;

const s = (max: number) => z.string().max(max).default('');

export const CvCompactSchema = z
  .object({
    language: z.enum(LANGUAGES),
    target: z
      .object({
        industry: s(LIMITS.shortText),
        specialization: s(LIMITS.shortText),
        yearsOfExperience: z
          .number()
          .min(0)
          .max(LIMITS.yearsOfExperienceMax)
          .nullable()
          .default(null),
      })
      .prefault({}),
    label: s(LIMITS.shortText),
    summary: s(LIMITS.summary),
    work: z
      .array(
        z.object({
          position: s(LIMITS.mediumText),
          company: s(LIMITS.mediumText),
          startDate: s(10),
          endDate: s(10),
          isCurrent: z.boolean().default(false),
          summary: s(COMPACT_LIMITS.summary),
          highlights: z
            .array(z.string().max(LIMITS.highlight))
            .max(COMPACT_LIMITS.highlights)
            .default([]),
        }),
      )
      .max(COMPACT_LIMITS.work)
      .default([]),
    education: z
      .array(
        z.object({
          institution: s(LIMITS.mediumText),
          area: s(LIMITS.mediumText),
          studyType: s(LIMITS.shortText),
          endDate: s(10),
        }),
      )
      .max(COMPACT_LIMITS.education)
      .default([]),
    skills: z.array(z.string().max(LIMITS.skillName)).max(COMPACT_LIMITS.skills).default([]),
    languages: z
      .array(
        z.object({
          language: s(LIMITS.languageName),
          fluency: z.enum(FLUENCY_LEVELS).nullable().default(null),
          certificate: s(LIMITS.languageCertificate),
        }),
      )
      .max(COMPACT_LIMITS.languages)
      .default([]),
    certificates: z
      .array(z.string().max(LIMITS.mediumText))
      .max(COMPACT_LIMITS.certificates)
      .default([]),
    projects: z
      .array(
        z.object({
          name: s(LIMITS.mediumText),
          role: s(LIMITS.shortText),
          description: s(COMPACT_LIMITS.summary),
          highlights: z.array(z.string().max(LIMITS.highlight)).max(3).default([]),
        }),
      )
      .max(COMPACT_LIMITS.projects)
      .default([]),
    awards: z.array(z.string().max(LIMITS.mediumText)).max(COMPACT_LIMITS.awards).default([]),
  })
  .meta({
    id: 'CvCompact',
    description:
      'CV rút gọn gửi cho AI: không có họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh. Tạo bằng toCompactCv(cv).',
  });
export type CvCompact = z.output<typeof CvCompactSchema>;

const cut = (value: string, max: number) =>
  (value.length > max ? value.slice(0, max) : value).trim();
const nonEmpty = (values: readonly string[]) => values.map((v) => v.trim()).filter(Boolean);

/** Tạo CV rút gọn (đã bỏ thông tin cá nhân) từ CV đầy đủ. */
export function toCompactCv(cv: Cv): CvCompact {
  return CvCompactSchema.parse({
    language: cv.language,
    target: cv.target,
    label: cv.basics.label,
    summary: cut(cv.basics.summary, COMPACT_LIMITS.summary),
    work: cv.work.slice(0, COMPACT_LIMITS.work).map((w) => ({
      position: w.position,
      company: w.name,
      startDate: w.startDate,
      endDate: w.endDate,
      isCurrent: w.isCurrent,
      summary: cut(w.summary, COMPACT_LIMITS.summary),
      highlights: nonEmpty(w.highlights).slice(0, COMPACT_LIMITS.highlights),
    })),
    education: cv.education.slice(0, COMPACT_LIMITS.education).map((e) => ({
      institution: e.institution,
      area: e.area,
      studyType: e.studyType,
      endDate: e.endDate,
    })),
    skills: cv.skills.slice(0, COMPACT_LIMITS.skills).map((sk) => sk.name),
    languages: cv.languages
      .filter((l) => l.language.trim())
      .slice(0, COMPACT_LIMITS.languages)
      .map((l) => ({ language: l.language, fluency: l.fluency, certificate: l.certificate })),
    certificates: nonEmpty(cv.certificates.map((c) => c.name)).slice(
      0,
      COMPACT_LIMITS.certificates,
    ),
    projects: cv.projects.slice(0, COMPACT_LIMITS.projects).map((p) => ({
      name: p.name,
      role: p.role,
      description: cut(p.description, COMPACT_LIMITS.summary),
      highlights: nonEmpty(p.highlights).slice(0, 3),
    })),
    awards: nonEmpty(cv.awards.map((a) => a.title)).slice(0, COMPACT_LIMITS.awards),
  });
}
