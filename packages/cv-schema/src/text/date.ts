/*
 * Đọc ngày tháng viết tự do trong CV về dạng của schema: "YYYY", "YYYY-MM" (PartialDate)
 * hoặc "YYYY-MM-DD" (ngày sinh). Không đọc được thì trả null để phía gọi để trống và cảnh báo.
 */

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/** "Hiện tại", "Nay", "Present"… (đang làm / đang học). */
const PRESENT =
  /^(?:đến\s+|tới\s+|to\s+|until\s+)?(?:hiện\s*tại|hiện\s*nay|nay|bây\s*giờ|present|now|current(?:ly)?|today|ongoing|to\s+date)$/iu;

const MIN_YEAR = 1950;
const MAX_YEAR = 2100;

const pad = (n: number) => String(n).padStart(2, '0');
const validYear = (y: number) => y >= MIN_YEAR && y <= MAX_YEAR;
const validMonth = (m: number) => m >= 1 && m <= 12;

function validDay(year: number, month: number, day: number): boolean {
  if (day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export interface ParsedDate {
  /** "YYYY", "YYYY-MM", "YYYY-MM-DD" hoặc '' (trống / "Hiện tại"). */
  value: string;
  /** true khi chuỗi gốc là "Hiện tại", "Nay", "Present"… */
  isCurrent: boolean;
}

const normalize = (raw: string) =>
  raw
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[([]|[)\].,]$/g, '')
    .trim();

/** Ngày/tháng/năm đầy đủ: DD/MM/YYYY (kiểu Việt Nam), MM/DD/YYYY khi rõ ràng, YYYY-MM-DD. */
function fullDate(s: string): string | null {
  let m = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(s);
  if (m) {
    let day = Number(m[1]);
    let month = Number(m[2]);
    const year = Number(m[3]);
    // Mặc định ngày trước tháng; chỉ đảo khi số thứ hai không thể là tháng (12/25/1998)
    if (month > 12 && day <= 12) [day, month] = [month, day];
    return validYear(year) && validMonth(month) && validDay(year, month, day)
      ? `${year}-${pad(month)}-${pad(day)}`
      : null;
  }
  m = /^(\d{4})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})$/.exec(s);
  if (m) {
    const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return validYear(year) && validMonth(month) && validDay(year, month, day)
      ? `${year}-${pad(month)}-${pad(day)}`
      : null;
  }
  // "14 Feb 1998", "14 tháng 2 năm 1998", "Feb 14, 1998"
  m = /^(\d{1,2})\s+(?:tháng\s+)?([a-z]+|\d{1,2})\.?,?\s+(?:năm\s+)?(\d{4})$/iu.exec(s);
  const m2 = /^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(s);
  const parts = m ? [m[1], m[2], m[3]] : m2 ? [m2[2], m2[1], m2[3]] : null;
  if (parts) {
    const day = Number(parts[0]);
    const monthText = parts[1]!.toLowerCase();
    const month = /^\d+$/.test(monthText) ? Number(monthText) : (MONTHS[monthText] ?? 0);
    const year = Number(parts[2]);
    return validYear(year) && validMonth(month) && validDay(year, month, day)
      ? `${year}-${pad(month)}-${pad(day)}`
      : null;
  }
  return null;
}

/**
 * Đọc một mốc thời gian trong CV:
 * "Tháng 3/2021", "T3/2021", "03/2021", "3-2021", "2021.03", "2021-03", "Mar 2021", "March 2021",
 * "2021", "14/02/2021" và "Hiện tại" / "Nay" / "Present" / "Now".
 * Chuỗi rỗng → `{ value: '', isCurrent: false }`; không đọc được → null.
 */
export function parseDateText(raw: string): ParsedDate | null {
  const s = normalize(raw);
  if (!s) return { value: '', isCurrent: false };
  if (PRESENT.test(s)) return { value: '', isCurrent: true };

  const full = fullDate(s);
  if (full) return { value: full, isCurrent: false };

  // Năm
  let m = /^(?:năm\s+)?(\d{4})$/iu.exec(s);
  if (m) return validYear(Number(m[1])) ? { value: m[1]!, isCurrent: false } : null;

  // Tháng/năm: "Tháng 3/2021", "tháng 03 năm 2021", "T3/2021", "T.3-2021", "03/2021", "3.2021"
  m = /^(?:tháng|th\.?|t\.?)?\s*(\d{1,2})\s*(?:[/.-]|\s+năm\s+|\s+)\s*(\d{4})$/iu.exec(s);
  if (m) {
    const [month, year] = [Number(m[1]), Number(m[2])];
    return validMonth(month) && validYear(year)
      ? { value: `${year}-${pad(month)}`, isCurrent: false }
      : null;
  }

  // Năm/tháng: "2021.03", "2021-03", "2021/3"
  m = /^(\d{4})\s*[/.-]\s*(\d{1,2})$/.exec(s);
  if (m) {
    const [year, month] = [Number(m[1]), Number(m[2])];
    return validMonth(month) && validYear(year)
      ? { value: `${year}-${pad(month)}`, isCurrent: false }
      : null;
  }

  // Tên tháng tiếng Anh: "Mar 2021", "March 2021", "Mar. 2021", "Mar-2021", "Sept, 2021"
  m = /^([a-z]+)\.?\s*[,\-/]?\s*(\d{4})$/i.exec(s);
  if (m) {
    const month = MONTHS[m[1]!.toLowerCase()];
    const year = Number(m[2]);
    return month && validYear(year) ? { value: `${year}-${pad(month)}`, isCurrent: false } : null;
  }
  return null;
}

/** Dấu nối hai mốc thời gian: "–", "-", "—", "~", "to", "đến", "tới". */
const RANGE_SEPARATOR = /\s*(?:[–—~]|\s-\s|-(?=\s*\p{L})|\bto\b|\bđến\b|\btới\b|\buntil\b)\s*/iu;

export interface ParsedDateRange {
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

/**
 * Đọc một khoảng thời gian viết chung một chuỗi: "T3/2022 – Hiện tại", "2016 - 2020",
 * "06/2020 to 02/2022". Trả null nếu không phải khoảng thời gian hoặc có mốc không đọc được.
 */
export function parseDateRangeText(raw: string): ParsedDateRange | null {
  const s = normalize(raw);
  let parts = s.split(RANGE_SEPARATOR);
  // "2016-2020": gạch nối liền giữa hai năm
  if (parts.length !== 2) {
    const years = /^(\d{4})\s*-\s*(\d{4})$/.exec(s);
    parts = years ? [years[1]!, years[2]!] : parts;
  }
  if (parts.length !== 2) return null;
  const start = parseDateText(parts[0]!);
  const end = parseDateText(parts[1]!);
  if (!start || !end || start.isCurrent || !start.value) return null;
  return { startDate: start.value, endDate: end.value, isCurrent: end.isCurrent };
}

/**
 * Ngày sinh: chỉ nhận ngày đầy đủ (DD/MM/YYYY, YYYY-MM-DD, "14 Feb 1998"…) → "YYYY-MM-DD".
 * Thiếu ngày hoặc tháng → null.
 */
export function parseBirthDate(raw: string): string | null {
  const s = normalize(raw);
  return s ? fullDate(s) : null;
}
