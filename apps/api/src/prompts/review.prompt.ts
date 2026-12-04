import {
  COMPACT_LIMITS,
  FLUENCY_LABELS,
  yearsBucket,
  type Cv,
  type Language,
  type ReviewCheck,
  type ReviewCheckId,
} from '@cv-assist/cv-schema';
import { z } from 'zod';
import { userData } from './shared/data-block.js';
import { experienceRangeLine } from './shared/experience.js';
import { LANGUAGE_NAMES, NEUTRAL_PERSON_RULE, buildInstructions } from './shared/rules.js';

/*
 * /review: góp ý của AI cho CV (phần điểm do code chấm, AI không chấm điểm).
 * CV gửi cho model ĐÃ BỎ thông tin cá nhân: không có họ tên, ngày sinh, giới tính, email, SĐT,
 * địa chỉ, ảnh, website/profile (giống toCompactCv). Mỗi dòng mở đầu bằng đường dẫn trường thật
 * của CV ("[work.0.highlights.1]") để model trả về đúng chỗ cần sửa; code kiểm lại đường dẫn.
 */

export const ReviewLlmOutputSchema = z.object({
  suggestions: z
    .array(
      z.object({
        field: z.string().describe('Field path copied from the [brackets] in <user_data>'),
        message: z.string().describe('The suggestion, in Vietnamese, 1–2 sentences'),
        example: z
          .string()
          .describe('Improved version of that line in the CV language, or an empty string'),
      }),
    )
    .describe('3–5 suggestions, most important first'),
});
export type ReviewLlmOutput = z.output<typeof ReviewLlmOutputSchema>;

/** Mô tả ngắn (cho model) các lỗi code đã tìm thấy, để model không lặp lại. */
const CHECK_HINTS: Partial<Record<ReviewCheckId, string>> = {
  'sections.summary': 'the career objective is missing',
  'sections.experience': 'no work experience or project yet',
  'sections.education': 'no education yet',
  'sections.skills': 'fewer than 5 skills',
  'summary.length': 'the career objective is too short or too long',
  'bullets.actionVerb': 'bullets that do not start with an action verb',
  'bullets.metrics': 'too few bullets with numbers',
  'bullets.length': 'bullets that are too long, or jobs with fewer than 2 bullets',
  'dates.consistent': 'inconsistent or missing dates',
  'text.placeholders': 'unfilled [placeholders]',
  'text.language': 'paragraphs written in the other language',
  'length.total': 'overall length outside 1–2 pages',
};

export interface RenderedReviewCv {
  /** Văn bản gửi cho model (mỗi dòng có đường dẫn trường). */
  text: string;
  /** Các đường dẫn hợp lệ cho `field` (dòng đã gửi, phần tử, mục). */
  paths: Set<string>;
  /** Mọi đoạn chữ đã gửi (để kiểm số liệu, bằng cấp trong câu ví dụ). */
  sources: string[];
}

/** Số gạch đầu dòng tối đa gửi cho model ở mỗi mục. */
const REVIEW_HIGHLIGHTS = 6;

const cut = (value: string, max: number) =>
  (value.length > max ? `${value.slice(0, max)}…` : value).replace(/\s+/g, ' ').trim();

/** Trình bày CV (đã bỏ thông tin cá nhân) cho model, giữ đúng chỉ số phần tử của CV. */
export function renderReviewCv(cv: Cv): RenderedReviewCv {
  const lines: string[] = [];
  const paths = new Set<string>();
  const sources: string[] = [];
  const add = (path: string, label: string, value: string) => {
    const text = value.trim();
    if (!text) return;
    lines.push(`[${path}] ${label}${text}`);
    paths.add(path);
    sources.push(text);
  };
  const range = (start: string, end: string, current: boolean) =>
    start || end || current ? ` (${start || '?'} – ${current ? 'now' : end || '?'})` : '';

  const { industry, specialization, yearsOfExperience } = cv.target;
  const role = [industry, specialization].filter(Boolean).join(' / ');
  if (role) {
    lines.push(`Target role: ${role}`);
    // Không có đường dẫn (không sửa được ở trình soạn) nhưng là dữ kiện thật: "B2B"… dùng được
    sources.push(role);
  }
  if (yearsOfExperience !== null) {
    // Khoảng tự chọn ở định hướng, viết bằng chữ ("3–5 years"), KHÔNG phải số thật: không đưa vào
    // `sources`, nên số trong khoảng không thành số "có căn cứ" cho lớp chặn số
    lines.push(`Years of experience: ${experienceRangeLine(yearsBucket(yearsOfExperience))}`);
  }
  add('basics.label', 'Title: ', cv.basics.label);
  add('basics.summary', 'Career objective: ', cut(cv.basics.summary, COMPACT_LIMITS.summary));

  interface Entry {
    head: string;
    dates: string;
    descriptionKey: 'summary' | 'description';
    description: string;
    highlights: readonly string[];
  }
  const entries: Array<[section: string, title: string, items: Entry[]]> = [
    [
      'work',
      'Experience',
      cv.work.slice(0, COMPACT_LIMITS.work).map((w) => ({
        head: [w.position, w.name].filter(Boolean).join(' at '),
        dates: range(w.startDate, w.endDate, w.isCurrent),
        descriptionKey: 'summary',
        description: w.summary,
        highlights: w.highlights,
      })),
    ],
    [
      'projects',
      'Project',
      cv.projects.slice(0, COMPACT_LIMITS.projects).map((p) => ({
        head: [p.name, p.role].filter(Boolean).join(' – '),
        dates: range(p.startDate, p.endDate, p.isCurrent),
        descriptionKey: 'description',
        description: p.description,
        highlights: p.highlights,
      })),
    ],
    [
      'activities',
      'Activity',
      cv.activities.slice(0, COMPACT_LIMITS.projects).map((a) => ({
        head: [a.position, a.organization].filter(Boolean).join(' at '),
        dates: range(a.startDate, a.endDate, a.isCurrent),
        descriptionKey: 'summary',
        description: a.summary,
        highlights: a.highlights,
      })),
    ],
  ];
  for (const [section, title, items] of entries) {
    if (items.length) paths.add(section);
    items.forEach((item, i) => {
      const path = `${section}.${i}`;
      add(path, `${title} ${i + 1}: `, `${item.head}${item.dates}`);
      add(
        `${path}.${item.descriptionKey}`,
        'Description: ',
        cut(item.description, COMPACT_LIMITS.summary),
      );
      if (item.highlights.some((h) => h.trim())) paths.add(`${path}.highlights`);
      item.highlights
        .slice(0, REVIEW_HIGHLIGHTS)
        .forEach((h, j) => add(`${path}.highlights.${j}`, '• ', h));
    });
  }
  cv.education.slice(0, COMPACT_LIMITS.education).forEach((e, i) => {
    paths.add('education');
    add(
      `education.${i}`,
      `Education ${i + 1}: `,
      `${[e.studyType, e.area, e.institution].filter(Boolean).join(', ')}${range(e.startDate, e.endDate, e.isCurrent)}`,
    );
  });
  paths.add('skills');
  add(
    'skills',
    'Skills: ',
    cv.skills
      .slice(0, COMPACT_LIMITS.skills)
      .map((s) => s.name)
      .join(', ') || '(none)',
  );
  add(
    'languages',
    'Languages: ',
    cv.languages
      .filter((l) => l.language.trim())
      .slice(0, COMPACT_LIMITS.languages)
      .map((l) =>
        [l.language, l.fluency ? FLUENCY_LABELS.en[l.fluency] : '', l.certificate]
          .filter(Boolean)
          .join(' – '),
      )
      .join('; '),
  );
  add(
    'certificates',
    'Certificates: ',
    cv.certificates
      .slice(0, COMPACT_LIMITS.certificates)
      .map((c) => c.name)
      .filter(Boolean)
      .join(', '),
  );
  add(
    'awards',
    'Awards: ',
    cv.awards
      .slice(0, COMPACT_LIMITS.awards)
      .map((a) => a.title)
      .filter(Boolean)
      .join(', '),
  );
  return { text: lines.join('\n'), paths, sources };
}

export interface ReviewPromptInput {
  /** Kết quả của renderReviewCv. */
  cvText: string;
  language: Language;
  /** Các mục kiểm tra bằng code chưa đạt. */
  failedChecks: readonly Pick<ReviewCheck, 'id' | 'issues'>[];
}

export const reviewPrompt = {
  feature: 'review',
  tier: 'main',
  thinking: 'lowest',
  schema: ReviewLlmOutputSchema,

  build(input: ReviewPromptInput): { instructions: string; prompt: string } {
    const known = input.failedChecks
      .filter((check) => CHECK_HINTS[check.id])
      .map((check) => {
        const fields = check.issues
          .map((issue) => issue.field)
          .filter(Boolean)
          .slice(0, 6);
        return `${CHECK_HINTS[check.id]}${fields.length ? ` (${fields.join(', ')})` : ''}`;
      });
    const instructions = buildInstructions({
      languageRule: `Write every "message" in Vietnamese with complete and correct diacritics, natural like an experienced Vietnamese recruiter, addressing the candidate as "bạn". Write every "example" in ${LANGUAGE_NAMES[input.language]}, the language of the CV${input.language === 'vi' ? ', keeping common English technical terms and product names unchanged' : ''}.`,
      task: [
        'Review the CV in <user_data> like an experienced recruiter in Vietnam and give 3–5 specific, actionable suggestions that would most improve it for the target role. Most important first. Each suggestion is about ONE line or item.',
        'Each line of <user_data> starts with a field path in square brackets, e.g. [work.0.highlights.1]. Set "field" to the exact path of the line the suggestion is about, copied from the brackets. For a whole item use its path (e.g. work.0); for something missing from Skills use "skills".',
        '"message": 1–2 sentences saying what to change and why, quoting a few words of the original line when useful.',
        '"example": an improved version of that line using ONLY facts already in <user_data>. When a number would make it stronger but is not given, write a square-bracket placeholder such as [X%] or [số khách hàng] (in English: [number of clients]). Use an empty string when the suggestion is not a rewrite of a line (e.g. adding a skill the candidate has).',
        'The years of experience, when given as a range chosen by the candidate (e.g. "3–5 years"), are not an exact number: never write one specific number of years for them. If an example mentions the total experience, write the range exactly as given, or leave the years out.',
        'Focus on what automated checks cannot judge: vague or generic statements, tasks without a result, weak relevance to the target role, unclear scope or responsibility, an objective that is not tailored to the role, important skills for the role that are missing (suggest adding them only if the candidate really has them).',
        known.length
          ? `Automated checks already found these problems and show them to the user separately; do not repeat them unless your suggestion gives a concrete rewrite: ${known.join('; ')}.`
          : 'Automated checks found no structural problems; focus on content quality.',
        'Never give a score, grade, rating or percentage for the CV. Never comment on or ask for name, age, date of birth, gender, photo, marital status or contact details. Do not suggest changes to layout, fonts, colours or the template.',
        NEUTRAL_PERSON_RULE,
      ],
    });
    return { instructions, prompt: userData(input.cvText) };
  },
} as const;
