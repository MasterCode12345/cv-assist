import {
  REVIEW_CHECK_IDS,
  type ReviewCheck,
  type ReviewCheckId,
  type ReviewIssue,
  type ReviewResult,
} from '../api/review.js';
import type { Cv } from '../cv.js';
import type { Language } from '../enums.js';
import { toVnNationalNumber } from '../phone.js';
import { PLACEHOLDER_PATTERN, findPlaceholders } from '../placeholders.js';
import { countJunkCharacters } from '../text/clean.js';
import { forEachTextField } from '../text-fields.js';
import { classifyBulletStart } from './action-verbs.js';
import { REVIEW_CHECK_LABELS, REVIEW_THRESHOLDS as T, REVIEW_WEIGHTS } from './rules.js';

/*
 * Chấm điểm CV bằng code: hàm thuần, chạy được trên trình duyệt (cập nhật mỗi khi người dùng gõ),
 * trên server (/review) và ở bên tích hợp (vnejob). Không gọi AI, không tốn lượt.
 * Không dùng tuổi, ngày sinh, giới tính hay ảnh để chấm.
 */

export interface ReviewOptions {
  /** Thời điểm hiện tại (để kiểm tra ngày ở tương lai). Mặc định: bây giờ. */
  now?: Date;
}

// ---- Tiện ích chữ ------------------------------------------------------------------------

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** Viết tắt có dấu chấm không kết thúc câu ("TP. Hồ Chí Minh", "e.g."). */
const ABBREVIATIONS =
  /\b(?:TP|Tp|Q|P|ThS|TS|PGS|GS|KS|CN|Mr|Mrs|Ms|Dr|St|Co|Inc|Ltd|Jr|Sr|vs|etc|e\.g|i\.e)\./g;

/** Số câu của một đoạn (bỏ qua dấu chấm trong số thập phân và chữ viết tắt). */
export function countSentences(text: string): number {
  const prepared = text
    .replace(ABBREVIATIONS, (match) => match.replace(/\./g, ''))
    .replace(/(\d)[.,](\d)/g, '$1$2');
  return prepared
    .split(/[.!?…]+(?=\s|$)|\n+/)
    .map((part) => part.trim())
    .filter((part) => words(part).length >= 2).length;
}

/** Đoạn ngắn để người dùng nhận ra chỗ cần sửa (không cắt giữa từ). */
function excerpt(text: string, max = 70): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;
const decimal = (value: number) => value.toFixed(1).replace('.', ',');

const VI_CHARS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu;
const VI_FUNCTION_WORDS = new Set(
  'và của các những cho với trong được là tại đã để một này khi từ theo về có không người việc'.split(
    ' ',
  ),
);
const EN_FUNCTION_WORDS = new Set(
  'the and of to in with for on at by from is are was were an a this that as into over'.split(' '),
);

/**
 * Ngôn ngữ của một đoạn, chỉ khi thật rõ ràng (null nếu ngắn hoặc lẫn lộn), để không báo nhầm
 * tên riêng tiếng Việt trong CV tiếng Anh ("Công ty TNHH Mỹ phẩm Thanh Lam") hay thuật ngữ tiếng Anh
 * trong CV tiếng Việt ("Facebook Ads", "Google Analytics").
 */
export function clearTextLanguage(text: string): Language | null {
  const list = text
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  if (list.length < 6) return null;
  const share = (test: (w: string) => boolean) => list.filter(test).length / list.length;
  const viMarked = share((w) => VI_CHARS.test(w));
  const viFunction = share((w) => VI_FUNCTION_WORDS.has(w));
  const enFunction = share((w) => EN_FUNCTION_WORDS.has(w));
  if (viMarked >= 0.25 && viFunction >= 0.08) return 'vi';
  if (viMarked < 0.05 && enFunction >= 0.1) return 'en';
  return null;
}

// ---- Ngày tháng --------------------------------------------------------------------------

type Precision = 'year' | 'month' | 'day';

function parseDate(
  value: string,
): { year: number; month: number | null; precision: Precision } | null {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value.trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: match[2] ? Number(match[2]) : null,
    precision: match[3] ? 'day' : match[2] ? 'month' : 'year',
  };
}

/** Số tháng kể từ năm 0; tháng không rõ thì lấy đầu năm (ngày bắt đầu) hoặc cuối năm (ngày kết thúc). */
function monthIndex(date: { year: number; month: number | null }, end: boolean): number {
  return date.year * 12 + (date.month ?? (end ? 12 : 1));
}

// ---- Số trang ----------------------------------------------------------------------------

/**
 * Kích thước ước tính một trang A4 của bản xem trước (cỡ chữ 13px, khổ chữ ~95 ký tự).
 * Hiệu chỉnh 2026-12-03 bằng cách đo chiều cao bản in thật của 5 CV giả trên cả 4 mẫu:
 * sai lệch so với trung bình 4 mẫu ≤ 0,1 trang; giữa các mẫu chênh nhau tới ±0,25 trang.
 */
const CHARS_PER_LINE = 95;
const LINES_PER_PAGE = 44;
/** Dòng tiêu đề + thời gian của mỗi mục (kinh nghiệm, dự án…). */
const ENTRY_LINES = 2;
/** Họ tên, chức danh, liên hệ. */
const HEADER_LINES = 4;

const lineCount = (text: string) =>
  text.trim()
    ? text
        .trim()
        .split('\n')
        .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / CHARS_PER_LINE)), 0)
    : 0;

/**
 * Ước tính số trang A4 khi in (bằng số dòng chữ, không đo bố cục thật).
 * Đủ để phân biệt "quá ngắn" / "1–2 trang" / "quá dài"; sai số khoảng ±0,3 trang tùy mẫu.
 */
export function estimatePages(cv: Cv): number {
  const b = cv.basics;
  let lines = HEADER_LINES;
  const section = (count: number, body: number) => (count > 0 ? 2 + body : 0);
  lines += section(b.summary.trim() ? 1 : 0, lineCount(b.summary));
  const entries = (
    items: ReadonlyArray<{ summary?: string; description?: string; highlights?: string[] }>,
  ) =>
    items.reduce(
      (sum, item) =>
        sum +
        ENTRY_LINES +
        lineCount(item.summary ?? item.description ?? '') +
        (item.highlights ?? []).reduce((s, h) => s + lineCount(h), 0),
      0,
    );
  lines += section(cv.work.length, entries(cv.work));
  lines += section(cv.projects.length, entries(cv.projects));
  lines += section(cv.activities.length, entries(cv.activities));
  lines += section(cv.education.length, entries(cv.education));
  const skillChars = cv.skills.reduce((sum, s) => sum + s.name.length + 4, 0);
  lines += section(cv.skills.length, Math.ceil(skillChars / CHARS_PER_LINE) + 1);
  lines += section(cv.languages.length, cv.languages.length);
  lines += section(cv.certificates.length, cv.certificates.length * 1.3);
  lines += section(cv.awards.length, entries(cv.awards.map((a) => ({ summary: a.summary }))));
  lines += section(cv.interests.length, 1);
  return lines / LINES_PER_PAGE;
}

// ---- Chấm --------------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[a-z]{2,}$/i;

/** SĐT Việt Nam hợp lệ, hoặc số quốc tế dạng +<mã nước> (8–15 chữ số). */
function validPhone(value: string): boolean {
  if (toVnNationalNumber(value)) return true;
  const digits = value.replace(/\D/g, '');
  return (
    /^\+(?!84)[1-9][\d\s().-]+$/.test(value.trim()) && digits.length >= 8 && digits.length <= 15
  );
}

const EXAMPLE_VERBS: Record<Language, string> = {
  vi: '“Xây dựng…”, “Triển khai…”, “Tối ưu…”',
  en: '“Built…”, “Led…”, “Reduced…”',
};

interface Bullet {
  field: string;
  text: string;
}

const hasText = (...values: string[]) => values.some((v) => v.trim().length > 0);

/**
 * Chấm điểm CV. Điểm = tổng trọng số các mục đạt / tổng trọng số các mục đang áp dụng × 100.
 * Mục không áp dụng (chưa có gì để kiểm) không tính vào điểm và không bị coi là trượt; thiếu hẳn
 * một phần (họ tên, liên hệ, kinh nghiệm…) đã bị trừ ở nhóm "Đủ các mục chính".
 */
export function reviewCv(cv: Cv, options: ReviewOptions = {}): ReviewResult {
  const now = options.now ?? new Date();
  const nowIndex = now.getFullYear() * 12 + now.getMonth() + 1;
  const b = cv.basics;
  const results = new Map<ReviewCheckId, Omit<ReviewCheck, 'id' | 'label' | 'weight'>>();
  const set = (id: ReviewCheckId, passed: boolean, detail: string, issues: ReviewIssue[] = []) => {
    const shown = issues.slice(0, T.maxIssuesPerCheck);
    if (issues.length > shown.length) {
      shown.push({ message: `Và ${issues.length - shown.length} chỗ khác tương tự.` });
    }
    results.set(id, { applicable: true, passed, detail, issues: shown, issueCount: issues.length });
  };
  /** Chưa có gì để kiểm: không tính điểm, không trượt. */
  const notApplicable = (id: ReviewCheckId, detail: string) =>
    results.set(id, { applicable: false, passed: false, detail, issues: [], issueCount: 0 });

  const work = cv.work
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => hasText(item.name, item.position, item.summary, ...item.highlights));
  const projects = cv.projects.filter((p) => hasText(p.name, p.description, ...p.highlights));
  const activities = cv.activities.filter((a) =>
    hasText(a.organization, a.position, a.summary, ...a.highlights),
  );
  const education = cv.education.filter((e) => hasText(e.institution, e.area, e.studyType));
  const bullets: Bullet[] = [];
  const withHighlights: Array<[string, ReadonlyArray<{ highlights: readonly string[] }>]> = [
    ['work', cv.work],
    ['projects', cv.projects],
    ['activities', cv.activities],
  ];
  for (const [section, items] of withHighlights) {
    items.forEach((item, i) =>
      item.highlights.forEach((text, j) => {
        if (text.trim())
          bullets.push({ field: `${section}.${i}.highlights.${j}`, text: text.trim() });
      }),
    );
  }
  // CV gần như trống thì các mục "không có lỗi" (ngày, chữ) chưa được tính là đạt
  const contentWords =
    words(b.summary).length +
    bullets.reduce((sum, bullet) => sum + words(bullet.text).length, 0) +
    cv.work.reduce((sum, w) => sum + words(w.summary).length, 0) +
    cv.projects.reduce((sum, p) => sum + words(p.description).length, 0);
  const hasContent = contentWords >= 10;
  const NO_CONTENT = 'Chưa có nội dung để kiểm tra';
  const noBulletsIssue: ReviewIssue = {
    field: work[0] ? `work.${work[0].index}.highlights` : 'work',
    message:
      'Chưa có gạch đầu dòng nào ở Kinh nghiệm hoặc Dự án. Có thể dùng “Gợi ý bằng AI” để chuyển phần mô tả thành gạch đầu dòng.',
  };

  // -- Đủ các mục chính
  set('sections.name', hasText(b.name), b.name.trim() ? 'Đã có' : 'Chưa có', [
    ...(hasText(b.name) ? [] : [{ field: 'basics.name', message: 'Thêm họ và tên.' }]),
  ]);
  const hasContact = hasText(b.email, b.phone);
  set('sections.contact', hasContact, hasContact ? 'Đã có' : 'Chưa có', [
    ...(hasContact
      ? []
      : [
          {
            field: 'basics.email',
            message: 'Thêm email hoặc số điện thoại để nhà tuyển dụng liên hệ.',
          },
        ]),
  ]);
  set('sections.summary', hasText(b.summary), hasText(b.summary) ? 'Đã có' : 'Chưa có', [
    ...(hasText(b.summary)
      ? []
      : [
          {
            field: 'basics.summary',
            message:
              'Thêm 2–4 câu về bạn là ai, thế mạnh và mong muốn (có thể dùng “Gợi ý bằng AI”).',
          },
        ]),
  ]);
  const studentActivities = cv.target.yearsOfExperience === 0 ? activities.length : 0;
  const experienceCount = work.length + projects.length + studentActivities;
  set(
    'sections.experience',
    experienceCount > 0,
    experienceCount > 0
      ? `${work.length} kinh nghiệm, ${projects.length} dự án`
      : 'Chưa có kinh nghiệm hay dự án',
    experienceCount > 0
      ? []
      : [
          {
            field: 'work',
            message:
              cv.target.yearsOfExperience === 0
                ? 'Thêm kinh nghiệm thực tập, một dự án hoặc hoạt động tiêu biểu.'
                : 'Thêm ít nhất một kinh nghiệm làm việc hoặc một dự án.',
          },
        ],
  );
  set(
    'sections.education',
    education.length > 0,
    education.length > 0 ? 'Đã có' : 'Chưa có',
    education.length > 0
      ? []
      : [{ field: 'education', message: 'Thêm trường, chuyên ngành hoặc bằng cấp.' }],
  );
  const skillCount = cv.skills.length;
  set(
    'sections.skills',
    skillCount >= T.minSkills,
    `${skillCount}/${T.minSkills} kỹ năng`,
    skillCount >= T.minSkills
      ? []
      : [
          {
            field: 'skills',
            message: `Thêm ít nhất ${T.minSkills - skillCount} kỹ năng nữa (chuyên môn, công cụ, kỹ năng mềm).`,
          },
        ],
  );

  // -- Liên hệ hợp lệ
  {
    const issues: ReviewIssue[] = [];
    if (b.email.trim() && !EMAIL_RE.test(b.email.trim())) {
      issues.push({
        field: 'basics.email',
        message: 'Email chưa đúng định dạng (ví dụ ten@example.com).',
        excerpt: excerpt(b.email),
      });
    }
    if (b.phone.trim() && !validPhone(b.phone)) {
      issues.push({
        field: 'basics.phone',
        message: 'Số điện thoại chưa đúng (ví dụ 0912 345 678).',
        excerpt: excerpt(b.phone),
      });
    }
    // Chưa có liên hệ: đã trừ ở "Có email hoặc số điện thoại", không trừ thêm ở đây
    if (!hasContact) notApplicable('contact.valid', 'Chưa có email hay số điện thoại để kiểm tra');
    else {
      set(
        'contact.valid',
        issues.length === 0,
        issues.length ? `${issues.length} chỗ chưa đúng` : 'Hợp lệ',
        issues,
      );
    }
  }

  // -- Mục tiêu nghề nghiệp
  {
    const summary = b.summary.trim();
    const sentences = countSentences(summary);
    const count = words(summary).length;
    const { summarySentences: S, summaryWords: W } = T;
    let issue: ReviewIssue | null = null;
    if (sentences < S.min || count < W.min) {
      issue = {
        field: 'basics.summary',
        message: `Mục tiêu hơi ngắn (${sentences} câu, ${count} từ). Nên viết ${S.min}–${S.max} câu: bạn là ai, thế mạnh, mong muốn.`,
      };
    } else if (sentences > S.max || count > W.max) {
      issue = {
        field: 'basics.summary',
        message: `Mục tiêu hơi dài (${sentences} câu, ${count} từ). Nên rút gọn còn ${S.min}–${S.max} câu (menu “Cải thiện → Ngắn gọn hơn”).`,
      };
    }
    if (!summary) notApplicable('summary.length', 'Chưa có mục tiêu nghề nghiệp');
    else
      set('summary.length', issue === null, `${sentences} câu, ${count} từ`, issue ? [issue] : []);
  }

  // -- Gạch đầu dòng
  {
    const weak: ReviewIssue[] = [];
    let verbs = 0;
    for (const bullet of bullets) {
      const kind = classifyBulletStart(bullet.text);
      if (kind === 'verb') verbs += 1;
      else {
        weak.push({
          field: bullet.field,
          excerpt: excerpt(bullet.text),
          message:
            kind === 'weak'
              ? `Cụm mở đầu chỉ nói nhiệm vụ, chưa nói rõ bạn đã làm gì. Nên bắt đầu bằng động từ, ví dụ ${EXAMPLE_VERBS[cv.language]}`
              : `Nên mở đầu bằng động từ hành động, ví dụ ${EXAMPLE_VERBS[cv.language]}`,
        });
      }
    }
    const ratio = bullets.length ? verbs / bullets.length : 0;
    if (!bullets.length) notApplicable('bullets.actionVerb', 'Chưa có gạch đầu dòng');
    else {
      set(
        'bullets.actionVerb',
        ratio >= T.actionVerbRatio,
        `${verbs}/${bullets.length} gạch (${percent(ratio)}), cần từ ${percent(T.actionVerbRatio)}`,
        weak,
      );
    }
  }
  {
    const withMetric = bullets.filter((bullet) =>
      /\d/.test(bullet.text.replace(new RegExp(PLACEHOLDER_PATTERN), '')),
    );
    const ratio = bullets.length ? withMetric.length / bullets.length : 0;
    const passed = ratio >= T.metricsRatio;
    const missing = bullets
      .filter((bullet) => !withMetric.includes(bullet))
      .map((bullet) => ({
        field: bullet.field,
        excerpt: excerpt(bullet.text),
        message: 'Thêm số liệu nếu có: %, số lượng, doanh số, thời gian tiết kiệm…',
      }));
    if (!bullets.length) notApplicable('bullets.metrics', 'Chưa có gạch đầu dòng');
    else {
      set(
        'bullets.metrics',
        passed,
        `${withMetric.length}/${bullets.length} gạch có số liệu (${percent(ratio)}), nên từ ${percent(T.metricsRatio)}`,
        passed ? [] : missing,
      );
    }
  }
  {
    const issues: ReviewIssue[] = [];
    for (const bullet of bullets) {
      if (bullet.text.length > T.bulletMaxChars) {
        issues.push({
          field: bullet.field,
          excerpt: excerpt(bullet.text),
          message: `Gạch này dài ${bullet.text.length} ký tự. Nên rút gọn còn 1–2 dòng (dưới ${T.bulletMaxChars} ký tự) hoặc tách đôi.`,
        });
      }
    }
    for (const { item, index } of work) {
      const count = item.highlights.filter((h) => h.trim()).length;
      if (count < T.minBulletsPerJob) {
        issues.push({
          field: `work.${index}.highlights`,
          excerpt: excerpt(item.position || item.name),
          message: `Kinh nghiệm này mới có ${count} gạch đầu dòng. Nên có 2–5 gạch nêu việc đã làm và kết quả.`,
        });
      }
    }
    // Áp dụng khi đã có gạch đầu dòng hoặc kinh nghiệm (kinh nghiệm chưa có gạch nào bị nhắc ở đây)
    if (bullets.length === 0 && work.length === 0) {
      notApplicable('bullets.length', 'Chưa có kinh nghiệm hay gạch đầu dòng');
    } else {
      set(
        'bullets.length',
        issues.length === 0,
        issues.length ? `${issues.length} chỗ cần xem lại` : 'Gọn, mỗi kinh nghiệm đủ gạch',
        issues.length || bullets.length ? issues : [noBulletsIssue],
      );
    }
  }

  // -- Ngày tháng
  {
    const issues: ReviewIssue[] = [];
    const precisions: Array<{ field: string; precision: Precision }> = [];
    /** Số kinh nghiệm/học vấn có nội dung (hai mục này bắt buộc có thời gian). */
    let requiredItems = 0;
    interface Dated {
      startDate: string;
      endDate: string;
      isCurrent: boolean;
      /** Mục có nội dung (mục trống vừa bấm "Thêm" thì chưa xét). */
      named: boolean;
    }
    const dated: Array<[section: string, items: Dated[], required: boolean]> = [
      ['work', cv.work.map((w) => ({ ...w, named: hasText(w.name, w.position) })), true],
      [
        'education',
        cv.education.map((e) => ({ ...e, named: hasText(e.institution, e.area, e.studyType) })),
        true,
      ],
      [
        'projects',
        cv.projects.map((p) => ({ ...p, named: hasText(p.name, p.description) })),
        false,
      ],
      [
        'activities',
        cv.activities.map((a) => ({ ...a, named: hasText(a.organization, a.position) })),
        false,
      ],
    ];
    for (const [section, items, required] of dated) {
      items.forEach((item, i) => {
        if (!item.named) return;
        if (required) requiredItems += 1;
        const field = (key: string) => `${section}.${i}.${key}`;
        const start = parseDate(item.startDate);
        const end = parseDate(item.endDate);
        if (start) precisions.push({ field: field('startDate'), precision: start.precision });
        if (end && !item.isCurrent)
          precisions.push({ field: field('endDate'), precision: end.precision });

        if (!start && !end && !item.isCurrent) {
          if (required) {
            issues.push({
              field: field('startDate'),
              message: 'Chưa có thời gian (tháng/năm bắt đầu, kết thúc).',
            });
          }
          return;
        }
        if (!start) {
          issues.push({
            field: field('startDate'),
            message: 'Có ngày kết thúc nhưng chưa có ngày bắt đầu.',
          });
        }
        if (start && monthIndex(start, false) > nowIndex) {
          issues.push({ field: field('startDate'), message: 'Ngày bắt đầu đang ở tương lai.' });
        }
        if (start && end && !item.isCurrent && monthIndex(start, false) > monthIndex(end, true)) {
          issues.push({
            field: field('endDate'),
            message: 'Ngày kết thúc đang trước ngày bắt đầu.',
          });
        }
        if (
          end &&
          !item.isCurrent &&
          section !== 'education' &&
          monthIndex(end, false) > nowIndex
        ) {
          issues.push({
            field: field('endDate'),
            message: 'Ngày kết thúc đang ở tương lai. Nếu vẫn đang làm, hãy chọn “Hiện tại”.',
          });
        }
        if (section === 'work' && start && !end && !item.isCurrent) {
          issues.push({
            field: field('endDate'),
            message: 'Chưa có ngày kết thúc. Nếu vẫn đang làm, hãy chọn “Hiện tại”.',
          });
        }
      });
    }
    // Cùng một kiểu ghi ngày: kiểu ít dùng hơn bị báo
    const counts = new Map<Precision, number>();
    for (const p of precisions) counts.set(p.precision, (counts.get(p.precision) ?? 0) + 1);
    if (counts.size > 1) {
      const main = [...counts.entries()].sort(
        (a, b) => b[1] - a[1] || (a[0] === 'month' ? -1 : 1),
      )[0]![0];
      const NAMES: Record<Precision, string> = {
        year: 'năm',
        month: 'tháng/năm',
        day: 'ngày/tháng/năm',
      };
      for (const p of precisions) {
        if (p.precision !== main) {
          issues.push({
            field: p.field,
            message: `Các mục khác ghi ${NAMES[main]}, chỗ này ghi ${NAMES[p.precision]}. Nên ghi cùng một kiểu.`,
          });
        }
      }
    }
    if (requiredItems === 0 && precisions.length === 0) {
      notApplicable('dates.consistent', 'Chưa có mục nào cần ghi thời gian');
    } else {
      set(
        'dates.consistent',
        issues.length === 0,
        issues.length ? `${issues.length} chỗ cần xem lại` : 'Hợp lý và cùng một kiểu',
        issues,
      );
    }
  }

  // -- Chữ
  {
    const hits = findPlaceholders(cv);
    if (!hasContent && hits.length === 0) notApplicable('text.placeholders', NO_CONTENT);
    else {
      set(
        'text.placeholders',
        hits.length === 0,
        hits.length ? `Còn ${hits.length} chỗ` : 'Không còn chỗ nào',
        hits.map((hit) => ({
          field: hit.field,
          excerpt: hit.context,
          message: `Thay “${hit.placeholder}” bằng thông tin thật (hoặc xóa đi nếu không có).`,
        })),
      );
    }
  }
  {
    const issues: ReviewIssue[] = [];
    forEachTextField(cv, (path, value) => {
      const junk = countJunkCharacters(value);
      if (junk > 0) {
        issues.push({
          field: path,
          excerpt: excerpt(value),
          message: `Có ${junk} ký tự lỗi (▯ hoặc ký tự icon). Hãy xóa hoặc gõ lại chỗ đó.`,
        });
      }
    });
    if (!hasContent && issues.length === 0) notApplicable('text.clean', NO_CONTENT);
    else
      set(
        'text.clean',
        issues.length === 0,
        issues.length ? `${issues.length} chỗ` : 'Sạch',
        issues,
      );
  }
  {
    const issues: ReviewIssue[] = [];
    const other = cv.language === 'en' ? 'tiếng Việt' : 'tiếng Anh';
    const own = cv.language === 'en' ? 'tiếng Anh' : 'tiếng Việt';
    const paragraphs: Bullet[] = [{ field: 'basics.summary', text: b.summary }];
    cv.work.forEach((w, i) => paragraphs.push({ field: `work.${i}.summary`, text: w.summary }));
    cv.projects.forEach((p, i) =>
      paragraphs.push({ field: `projects.${i}.description`, text: p.description }),
    );
    cv.activities.forEach((a, i) =>
      paragraphs.push({ field: `activities.${i}.summary`, text: a.summary }),
    );
    cv.education.forEach((e, i) =>
      paragraphs.push({ field: `education.${i}.summary`, text: e.summary }),
    );
    cv.awards.forEach((a, i) => paragraphs.push({ field: `awards.${i}.summary`, text: a.summary }));
    for (const item of [...paragraphs, ...bullets]) {
      const language = clearTextLanguage(item.text);
      if (language && language !== cv.language) {
        issues.push({
          field: item.field,
          excerpt: excerpt(item.text),
          message: `Đoạn này viết bằng ${other}, trong khi CV đang chọn ${own}. Hãy dịch lại (ô mô tả có menu “Cải thiện → Dịch”).`,
        });
      }
    }
    if (!hasContent && issues.length === 0) notApplicable('text.language', NO_CONTENT);
    else {
      set(
        'text.language',
        issues.length === 0,
        issues.length ? `${issues.length} đoạn viết bằng ${other}` : `Đều viết bằng ${own}`,
        issues,
      );
    }
  }

  // -- Độ dài
  {
    const pages = estimatePages(cv);
    const issues: ReviewIssue[] = [];
    if (pages < T.pages.min) {
      issues.push({
        message: `CV khá ngắn (ước tính ${decimal(pages)} trang). Bổ sung kinh nghiệm, dự án, kỹ năng hoặc thành tích.`,
      });
    } else if (pages > T.pages.max) {
      issues.push({
        message: `CV khá dài (ước tính ${decimal(pages)} trang). Nên gọn trong 2 trang: bỏ bớt gạch đầu dòng cũ hoặc mục ít liên quan tới vị trí ứng tuyển.`,
      });
    }
    if (!hasContent) notApplicable('length.total', 'Chưa đủ nội dung để ước tính');
    else
      set('length.total', issues.length === 0, `Ước tính khoảng ${decimal(pages)} trang`, issues);
  }

  const checks: ReviewCheck[] = REVIEW_CHECK_IDS.map((id) => ({
    id,
    label: REVIEW_CHECK_LABELS[id],
    weight: REVIEW_WEIGHTS[id],
    ...results.get(id)!,
  }));
  const ready =
    hasText(b.name, b.summary) ||
    work.length + education.length + projects.length + activities.length > 0 ||
    cv.skills.some((s) => hasText(s.name)) ||
    cv.languages.some((l) => hasText(l.language)) ||
    cv.certificates.some((c) => hasText(c.name)) ||
    cv.awards.some((a) => hasText(a.title));
  return { score: scoreOf(checks), ready, checks };
}

/** Điểm 0–100 trên các mục đang áp dụng. */
function scoreOf(checks: readonly ReviewCheck[]): number {
  const applicable = checks.filter((c) => c.applicable);
  const total = applicable.reduce((sum, c) => sum + c.weight, 0);
  const passed = applicable.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  return total ? Math.round((passed / total) * 100) : 0;
}

/** Điểm sẽ được cộng thêm nếu sửa đạt mục này (để giao diện ghi "+N điểm"). */
export function reviewGain(result: ReviewResult, id: ReviewCheckId): number {
  const check = result.checks.find((c) => c.id === id);
  if (!check?.applicable || check.passed) return 0;
  const fixed = result.checks.map((c) => (c.id === id ? { ...c, passed: true } : c));
  return scoreOf(fixed) - result.score;
}

/**
 * CV gần như trống (`ready` = false): 3–5 việc nên làm trước, theo thứ tự các mục chính
 * (họ tên, liên hệ, mục tiêu, kinh nghiệm, học vấn, kỹ năng). Mỗi việc có `field` để nhảy tới.
 */
export function reviewFirstSteps(result: ReviewResult, max = 5): ReviewIssue[] {
  return result.checks
    .filter((c) => c.id.startsWith('sections.') && c.applicable && !c.passed)
    .flatMap((c) => c.issues.filter((issue) => issue.field).slice(0, 1))
    .slice(0, max);
}
