import {
  CvSchema,
  LIMITS,
  addLanguageCertificate,
  cleanText,
  countJunkCharacters,
  createListItem,
  detectLanguage,
  getAtPath,
  languageOfCertificate,
  newId,
  normalizePhoneVN,
  parseBirthDate,
  parseDateRangeText,
  parseDateText,
  splitBullets,
  startsWithBullet,
  toNameCase,
  toVnNationalNumber,
  unwrapLines,
  type Cv,
  type CvInput,
  type Language,
  type ParseFileKind,
  type ParseWarning,
  type ParseWarningCode,
  type UncertainField,
} from '@cv-assist/cv-schema';
import { foldDiacritics } from '../../lib/text.js';
import type { ParsedCvLlm } from '../../prompts/parse.prompt.js';

/*
 * Biến đầu ra thô của model thành CV hợp lệ (PLAN §4.9 bước 5–8):
 * - làm sạch ký tự rác (lỗi b), nối dòng ngắt giữa câu (lỗi c), chuẩn hóa ngày/SĐT/email;
 * - kiểm tra chéo với lớp chữ gốc của file: email, SĐT, họ tên, địa chỉ (lỗi a), mục tiêu;
 * - giá trị đáng ngờ của Thông tin cá nhân bị GIỮ LẠI (không vào CV, applied = false), người dùng
 *   tự chọn "Vẫn dùng" ở màn xem lại; giá trị đáng ngờ trong danh sách chỉ được tô vàng (applied = true).
 * Hàm thuần, không log, không gọi mạng.
 */

export interface ParsedDocumentInfo {
  kind: ParseFileKind;
  textLayer: string;
  hasTextLayer: boolean;
  /** File có ảnh nhúng (DOCX) hoặc là ảnh chụp. */
  hasImages: boolean;
}

export interface PostprocessStats {
  /** Số ký tự rác (icon, U+FFFD, ▯…) đã bỏ. */
  removedCharacters: number;
  /** Số ô văn bản đã nối lại dòng bị ngắt. */
  unwrappedFields: number;
  /** Số giá trị bị giữ lại vì đáng ngờ. */
  withheldFields: number;
}

export interface PostprocessResult {
  cv: Cv;
  detectedLanguage: Language;
  warnings: ParseWarning[];
  uncertainFields: UncertainField[];
  stats: PostprocessStats;
}

const NO_TEXT_REASON = 'Ảnh chụp hoặc bản scan: không đối chiếu được với chữ trong file';

// ---- Làm sạch (lỗi b, c) ---------------------------------------------------------------------

/** Lỗi b: bỏ icon (vùng Private Use), "▯", U+FFFD…; gộp khoảng trắng. */
const clean = (value: string, multiline = false) => cleanText(value, { multiline });

/** Lỗi c: nối các dòng bị ngắt giữa câu. */
const unwrap = (value: string, language: Language) => unwrapLines(value, language);

// ---- Lớp chữ gốc ---------------------------------------------------------------------------

const EMAIL_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const PHONE_RE = /(?:\+|\b)(?:84|0)[\d\s.\-()]{7,16}\d/g;

/** Từ (đã bỏ dấu) và các dạng rút gọn của lớp chữ để so mờ. */
export interface TextLayer {
  available: boolean;
  /** Bỏ dấu, chữ thường, chỉ giữ chữ và số, mỗi từ cách một dấu cách. */
  folded: string;
  words: Set<string>;
  emails: Set<string>;
  phones: Set<string>;
  digits: string;
}

const foldWords = (value: string) =>
  foldDiacritics(value)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function readTextLayer(info: ParsedDocumentInfo): TextLayer {
  const raw = cleanText(info.textLayer, { multiline: true });
  // Email bị xuống dòng ở "@" (cột hẹp): "ten@\nexample.com"
  const joined = raw.replace(/\s*@\s*/g, '@');
  const emails = new Set((joined.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()));
  const phones = new Set(
    (raw.match(PHONE_RE) ?? [])
      .map((p) => toVnNationalNumber(p))
      .filter((p): p is string => p !== null),
  );
  const folded = foldWords(raw);
  return {
    available: info.hasTextLayer,
    folded: ` ${folded} `,
    words: new Set(folded.split(' ').filter(Boolean)),
    emails,
    phones,
    digits: raw.replace(/\D+/g, ''),
  };
}

const foundInLayer = (layer: TextLayer, value: string) => {
  const folded = foldWords(value);
  return folded.length > 0 && layer.folded.includes(` ${folded} `);
};

/** Tỉ lệ từ (≥ 2 ký tự) của `value` có trong lớp chữ. */
function wordCoverage(layer: TextLayer, value: string): number {
  const words = foldWords(value)
    .split(' ')
    .filter((w) => w.length >= 2);
  if (words.length === 0) return 1;
  return words.filter((w) => layer.words.has(w)).length / words.length;
}

// ---- Địa chỉ (lỗi a) -----------------------------------------------------------------------

const ADDRESS_WORDS =
  /\b(?:so|duong|pho|ngo|ngach|hem|kiet|phuong|quan|huyen|xa|thi xa|thi tran|thanh pho|tp|tinh|khu pho|ap|thon|to|khu|lo|tang|toa|chung cu|kdc|kcn|street|st|road|rd|ward|district|dist|city|province|avenue|ave|lane|village|commune|town|building|floor|apartment|block)\b/;

/** Tỉnh/thành và thành phố lớn (đã bỏ dấu) để nhận ra địa chỉ chỉ ghi "Hà Nội", "Đà Nẵng"… */
const PLACES =
  /\b(?:ha noi|hanoi|ho chi minh|hcm|sai gon|saigon|da nang|hai phong|can tho|an giang|vung tau|bac giang|bac kan|bac lieu|bac ninh|ben tre|binh dinh|binh duong|binh phuoc|binh thuan|ca mau|cao bang|dak lak|dak nong|dien bien|dong nai|dong thap|gia lai|ha giang|ha nam|ha tinh|hai duong|hau giang|hoa binh|hung yen|khanh hoa|kien giang|kon tum|lai chau|lam dong|lang son|lao cai|long an|nam dinh|nghe an|ninh binh|ninh thuan|phu tho|phu yen|quang binh|quang nam|quang ngai|quang ninh|quang tri|soc trang|son la|tay ninh|thai binh|thai nguyen|thanh hoa|hue|tien giang|tra vinh|tuyen quang|vinh long|vinh phuc|yen bai|nha trang|da lat|bien hoa|thu duc|vietnam|viet nam)\b/;

const DOMAIN_RE =
  /(?:https?:\/\/|www\.)|\b[\p{L}\p{N}-]+\.(?:com|vn|net|org|edu|gov|io|info|biz|me|co|dev|app)(?:\.[a-z]{2})?\b/iu;

export interface Contact {
  name: string;
  email: string;
  /** Phần số quốc gia của SĐT (không có +84/0), '' nếu không có. */
  phone: string;
}

/**
 * Lý do địa chỉ bị coi là nhận nhầm (lỗi a: "Sanitizer and gmail.com"), hoặc null nếu dùng được.
 * Địa chỉ không được chứa email, tên miền, SĐT; không trùng họ tên; không bị cắt giữa câu;
 * phải có dấu hiệu của địa chỉ (số nhà, từ khóa đường/phường/quận…, tên tỉnh thành) và
 * (khi có lớp chữ) phải có trong file.
 */
/** Tên tỉnh/thành bỏ tiền tố, hậu tố ("TP. Hồ Chí Minh", "Ho Chi Minh City" → "ho chi minh"). */
const cityCore = (value: string) =>
  foldWords(value)
    .replace(/^(?:thanh pho|tp|tinh)\s+/, '')
    .replace(/\s+(?:city|province)$/, '')
    .trim();

/**
 * Model hay chép tỉnh/thành vào cả ô Địa chỉ lẫn ô Tỉnh/Thành phố, nên bản xem trước hiện hai lần
 * ("…, Quận 1, Ho Chi Minh City · Ho Chi Minh City"). Ô Tỉnh/Thành phố đã có giá trị thì bỏ phần
 * cuối địa chỉ trùng với nó (không phân biệt dấu, tiền tố "TP."/hậu tố "City").
 */
export function stripTrailingCity(address: string, city: string): string {
  const core = cityCore(city);
  const parts = address.split(',');
  if (!core || parts.length < 2 || cityCore(parts.at(-1)!) !== core) return address;
  return parts.slice(0, -1).join(',').trim();
}

export function addressProblem(address: string, contact: Contact, layer: TextLayer): string | null {
  const folded = foldWords(address);
  if (address.includes('@')) return 'Có ký tự của email';
  if (DOMAIN_RE.test(address)) return 'Có tên miền hoặc địa chỉ website';
  const digits = address.replace(/\D+/g, '');
  if (digits.length >= 9 || (contact.phone && digits.includes(contact.phone))) {
    return 'Giống số điện thoại';
  }
  if (contact.name && folded === foldWords(contact.name)) return 'Trùng với họ tên';
  if (/(?:[,&\-–]|\b(?:and|or|of|with|va|hoac|cua|voi))$/i.test(foldDiacritics(address).trim())) {
    return 'Bị cắt giữa câu';
  }
  if (!/\d/.test(address) && !ADDRESS_WORDS.test(folded) && !PLACES.test(folded)) {
    return 'Không giống một địa chỉ';
  }
  if (layer.available && wordCoverage(layer, address) < 0.8) return 'Không tìm thấy trong file';
  return null;
}

/** Họ tên có hình dạng hợp lý (2–7 từ, không số, không @). */
const plausibleName = (name: string) =>
  !/[\d@]/.test(name) && name.split(/\s+/).length >= 2 && name.split(/\s+/).length <= 7;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---- Kết quả ------------------------------------------------------------------------------

/** Đường dẫn model dùng (theo schema của prompt) → đường dẫn trong CvSchema. */
function mapModelPath(path: string): string {
  return path
    .trim()
    .replace(/^basics\.address$/, 'basics.location.address')
    .replace(/^basics\.city$/, 'basics.location.city')
    .replace(/^work\.(\d+)\.company$/, 'work.$1.name');
}

/** Chuẩn hóa toàn bộ đầu ra của model. Không ném lỗi với đầu ra hợp lệ theo ParsedCvLlmSchema. */
export function buildParsedCv(output: ParsedCvLlm, info: ParsedDocumentInfo): PostprocessResult {
  const layer = readTextLayer(info);
  const warnings: ParseWarning[] = [];
  const uncertain: UncertainField[] = [];
  const stats: PostprocessStats = {
    removedCharacters: countJunkCharacters(JSON.stringify(output)),
    unwrappedFields: 0,
    withheldFields: 0,
  };
  const warn = (code: ParseWarningCode, message: string, field?: string) => {
    if (!warnings.some((w) => w.code === code && w.field === field)) {
      warnings.push(field ? { code, message, field } : { code, message });
    }
  };
  const withhold = (field: string, value: string, reason: string) => {
    stats.withheldFields++;
    uncertain.push({ field, value, reason, applied: false });
  };
  const flag = (field: string, value: string, reason: string) => {
    if (!uncertain.some((u) => u.field === field)) {
      uncertain.push({ field, value, reason, applied: true });
    }
  };

  const fromLayer = layer.available ? detectLanguage(info.textLayer) : null;
  const language: Language = fromLayer ?? output.detectedLanguage;

  const line = (value: string, max: number) => clean(value).slice(0, max);
  const block = (value: string, max: number) => {
    const cleaned = clean(value, true);
    const joined = unwrap(cleaned, language);
    if (joined !== cleaned) stats.unwrappedFields++;
    return joined.slice(0, max).trim();
  };
  const bullets = (items: readonly string[]) =>
    items
      .flatMap((item) => splitBullets(item, language))
      .map((item) => item.slice(0, LIMITS.highlight))
      .slice(0, LIMITS.highlightsPerItem);

  /** Mô tả tự do mà thực chất là danh sách gạch đầu dòng → chuyển sang highlights. */
  const describe = (summary: string, highlights: readonly string[], max: number) => {
    const lines = clean(summary, true).split('\n').filter(Boolean);
    if (lines.length >= 2 && lines.filter(startsWithBullet).length >= lines.length / 2) {
      return { summary: '', highlights: bullets([...highlights, summary]) };
    }
    return { summary: block(summary, max), highlights: bullets(highlights) };
  };

  const dates = (
    path: string,
    raw: { startDate: string; endDate: string },
  ): { startDate: string; endDate: string; isCurrent: boolean } => {
    const start = parseDateText(clean(raw.startDate));
    const end = parseDateText(clean(raw.endDate));
    if (!start) {
      // Model đôi khi ghi cả khoảng thời gian vào startDate: "2016 – 2020"
      const range = parseDateRangeText(clean(raw.startDate));
      if (range && (!end || !end.value)) return range;
      warn(
        'DATE_UNREADABLE',
        `Không đọc được thời gian "${clean(raw.startDate)}", vui lòng chọn lại.`,
        `${path}.startDate`,
      );
    }
    if (!end) {
      warn(
        'DATE_UNREADABLE',
        `Không đọc được thời gian "${clean(raw.endDate)}", vui lòng chọn lại.`,
        `${path}.endDate`,
      );
    }
    return {
      startDate: start?.value ?? '',
      endDate: end?.value ?? '',
      isCurrent: Boolean(end?.isCurrent || start?.isCurrent),
    };
  };

  const limitList = <T>(section: string, items: T[], max: number): T[] => {
    if (items.length > max) {
      warn(
        'ITEMS_TRUNCATED',
        `Mục ${section} có quá nhiều dòng, chỉ giữ ${max} dòng đầu.`,
        section,
      );
    }
    return items.slice(0, max);
  };

  // ---- Thông tin cá nhân --------------------------------------------------------------------
  const b = output.basics;
  const rawName = line(b.name, LIMITS.shortText);
  const name = toNameCase(rawName, language);
  const rawEmail = line(b.email, LIMITS.email).replace(/\s+/g, '').toLowerCase();
  const cleanedPhone = line(b.phone, LIMITS.phone);
  const national = toVnNationalNumber(cleanedPhone);
  const phone = normalizePhoneVN(cleanedPhone) ?? cleanedPhone;
  const address = line(b.address, LIMITS.address);

  const basics = {
    name: '',
    label: line(b.label, LIMITS.shortText),
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: b.gender === 'unknown' ? null : b.gender,
    location: { address: '', city: line(b.city, LIMITS.city) },
    summary: '',
    url: line(b.url, LIMITS.url),
    profiles: limitList(
      'Liên kết',
      b.profiles
        .map((p) => ({ network: line(p.network, 50), url: line(p.url, LIMITS.url) }))
        .filter((p) => p.url),
      LIMITS.items.profiles,
    ).map((p) => ({ id: newId(), ...p })),
  };

  if (name) {
    if (!layer.available) withhold('basics.name', name, NO_TEXT_REASON);
    else if (!plausibleName(name)) withhold('basics.name', name, 'Họ tên có vẻ không đúng');
    else if (!foundInLayer(layer, rawName)) {
      withhold('basics.name', name, 'Không tìm thấy trong file');
      warn(
        'NAME_NOT_FOUND',
        'Họ tên đọc được không có trong file nên chưa điền. Hãy kiểm tra lại.',
        'basics.name',
      );
    } else basics.name = name;
  }

  if (rawEmail) {
    if (!EMAIL_SHAPE.test(rawEmail)) withhold('basics.email', rawEmail, 'Không phải email hợp lệ');
    else if (!layer.available) withhold('basics.email', rawEmail, NO_TEXT_REASON);
    else if (!layer.emails.has(rawEmail)) {
      withhold('basics.email', rawEmail, 'Không khớp với email trong file');
      warn(
        'EMAIL_MISMATCH',
        'Email đọc được không khớp với nội dung file nên chưa điền. Hãy kiểm tra lại.',
        'basics.email',
      );
    } else basics.email = rawEmail;
  } else if (layer.available && layer.emails.size === 1) {
    withhold('basics.email', [...layer.emails][0]!, 'AI không đọc ra, nhưng file có email này');
  }

  if (cleanedPhone) {
    const digits = cleanedPhone.replace(/\D+/g, '');
    const inLayer = national
      ? layer.phones.has(national)
      : digits.length >= 6 && layer.digits.includes(digits);
    if (!layer.available) withhold('basics.phone', phone, NO_TEXT_REASON);
    else if (!inLayer) {
      withhold('basics.phone', phone, 'Không khớp với số điện thoại trong file');
      warn(
        'PHONE_MISMATCH',
        'Số điện thoại đọc được không khớp với nội dung file nên chưa điền. Hãy kiểm tra lại.',
        'basics.phone',
      );
    } else basics.phone = phone;
  } else if (layer.available && layer.phones.size === 1) {
    withhold(
      'basics.phone',
      `+84${[...layer.phones][0]!}`,
      'AI không đọc ra, nhưng file có số này',
    );
  }

  if (address) {
    const problem = addressProblem(
      address,
      { name, email: rawEmail, phone: national ?? '' },
      layer,
    );
    if (problem) {
      withhold(
        'basics.location.address',
        address,
        `Địa chỉ có thể bị nhận nhầm: ${problem.toLowerCase()}`,
      );
      warn(
        'ADDRESS_SUSPICIOUS',
        'Địa chỉ có thể bị nhận nhầm nên chưa điền. Hãy kiểm tra lại.',
        'basics.location.address',
      );
    } else if (!layer.available) {
      withhold('basics.location.address', address, NO_TEXT_REASON);
    } else basics.location.address = address;
  }
  if (
    basics.location.city &&
    (basics.location.city.includes('@') || DOMAIN_RE.test(basics.location.city))
  ) {
    withhold('basics.location.city', basics.location.city, 'Có ký tự của email hoặc tên miền');
    basics.location.city = '';
  }
  basics.location.address = stripTrailingCity(basics.location.address, basics.location.city);

  if (clean(b.dateOfBirth)) {
    const dob = parseBirthDate(clean(b.dateOfBirth));
    if (dob) basics.dateOfBirth = dob;
    else
      warn(
        'BIRTHDATE_INCOMPLETE',
        `Ngày sinh "${clean(b.dateOfBirth)}" chưa đủ ngày/tháng/năm nên chưa điền.`,
        'basics.dateOfBirth',
      );
  }

  const summary = block(b.summary, LIMITS.summary);
  if (summary) {
    // Không bịa: mục tiêu phải lấy từ file, không phải do model tự viết hay dịch
    if (layer.available && wordCoverage(layer, summary) < 0.7) {
      withhold('basics.summary', summary, 'Không khớp với nội dung file (có thể do AI tự viết)');
      warn(
        'SUMMARY_NOT_FOUND',
        'Mục tiêu nghề nghiệp đọc được không khớp với nội dung file nên chưa điền.',
        'basics.summary',
      );
    } else basics.summary = summary;
  }

  if (output.photoPresent || (info.kind === 'docx' && info.hasImages)) {
    warn(
      'PHOTO_NOT_IMPORTED',
      'CV có ảnh đại diện nhưng ảnh không được nhập. Vui lòng tải lại ảnh ở mục Thông tin cá nhân.',
      'basics.image',
    );
  }
  if (!layer.available) {
    warn(
      'NO_TEXT_LAYER',
      'CV là ảnh chụp hoặc bản scan nên không đối chiếu được. Hãy kiểm tra kỹ họ tên, email, số điện thoại và địa chỉ.',
    );
  }

  // ---- Danh sách ----------------------------------------------------------------------------
  const work = limitList('Kinh nghiệm', output.work, LIMITS.items.work)
    .map((w, i) => {
      const text = describe(w.summary, w.highlights, LIMITS.description);
      return createListItem('work', {
        name: line(w.company, LIMITS.mediumText),
        position: line(w.position, LIMITS.mediumText),
        location: line(w.location, LIMITS.city),
        ...dates(`work.${i}`, w),
        ...text,
      });
    })
    .filter((w) => w.name || w.position || w.highlights.length || w.summary);

  const education = limitList('Học vấn', output.education, LIMITS.items.education)
    .map((e, i) =>
      createListItem('education', {
        institution: line(e.institution, LIMITS.mediumText),
        area: line(e.area, LIMITS.mediumText),
        studyType: line(e.studyType, LIMITS.shortText),
        score: line(e.score, LIMITS.score),
        summary: block(e.summary, LIMITS.description),
        ...dates(`education.${i}`, e),
      }),
    )
    .filter((e) => e.institution || e.area || e.studyType);

  const seenSkills = new Set<string>();
  const skills = limitList(
    'Kỹ năng',
    output.skills
      .map((s) => ({ name: line(s.name, LIMITS.skillName), category: s.category }))
      .filter((s) => {
        const key = foldDiacritics(s.name);
        if (!key || seenSkills.has(key)) return false;
        seenSkills.add(key);
        return true;
      }),
    LIMITS.items.skills,
  ).map((s) => createListItem('skills', s));

  let languages = limitList('Ngoại ngữ', output.languages, LIMITS.items.languages)
    .map((l) =>
      createListItem('languages', {
        language: line(l.language, LIMITS.languageName),
        fluency: l.fluency === 'unknown' ? null : l.fluency,
        certificate: line(l.certificate, LIMITS.languageCertificate),
      }),
    )
    .filter((l) => l.language);

  const certificates: Cv['certificates'] = [];
  for (const c of output.certificates) {
    const certName = line(c.name, LIMITS.mediumText);
    if (!certName) continue;
    // IELTS, TOEIC, JLPT… thuộc mục Ngoại ngữ (không nhập trùng hai nơi)
    if (languageOfCertificate(certName)) {
      languages = addLanguageCertificate(languages, certName, language);
      continue;
    }
    if (certificates.length >= LIMITS.items.certificates) {
      warn(
        'ITEMS_TRUNCATED',
        `Mục Chứng chỉ có quá nhiều dòng, chỉ giữ ${LIMITS.items.certificates} dòng đầu.`,
        'certificates',
      );
      break;
    }
    const date = parseDateText(clean(c.date));
    certificates.push(
      createListItem('certificates', {
        name: certName,
        issuer: line(c.issuer, LIMITS.mediumText),
        date: date?.value ?? '',
        credentialId: line(c.credentialId, LIMITS.credentialId),
      }),
    );
  }

  const awards = limitList('Giải thưởng', output.awards, LIMITS.items.awards)
    .map((a) =>
      createListItem('awards', {
        title: line(a.title, LIMITS.mediumText),
        awarder: line(a.awarder, LIMITS.mediumText),
        date: parseDateText(clean(a.date))?.value ?? '',
        summary: block(a.summary, LIMITS.description),
      }),
    )
    .filter((a) => a.title);

  const projects = limitList('Dự án', output.projects, LIMITS.items.projects)
    .map((p, i) => {
      const text = describe(p.description, p.highlights, LIMITS.description);
      return createListItem('projects', {
        name: line(p.name, LIMITS.mediumText),
        role: line(p.role, LIMITS.shortText),
        entity: line(p.entity, LIMITS.mediumText),
        ...dates(`projects.${i}`, p),
        description: text.summary,
        highlights: text.highlights,
        keywords: p.keywords
          .map((k) => line(k, LIMITS.keyword))
          .filter(Boolean)
          .slice(0, LIMITS.keywordsPerItem),
      });
    })
    .filter((p) => p.name || p.description || p.highlights.length);

  const activities = limitList('Hoạt động', output.activities, LIMITS.items.activities)
    .map((a, i) => {
      const text = describe(a.summary, a.highlights, LIMITS.description);
      return createListItem('activities', {
        organization: line(a.organization, LIMITS.mediumText),
        position: line(a.position, LIMITS.mediumText),
        ...dates(`activities.${i}`, a),
        ...text,
      });
    })
    .filter((a) => a.organization || a.position || a.summary || a.highlights.length);

  const seenInterests = new Set<string>();
  const interests = limitList(
    'Sở thích',
    output.interests
      .flatMap((i) => clean(i).split(/\s*[,;]\s*/))
      .map((i) => i.slice(0, LIMITS.skillName))
      .filter((i) => {
        const key = foldDiacritics(i);
        if (!key || seenInterests.has(key)) return false;
        seenInterests.add(key);
        return true;
      }),
    LIMITS.items.interests,
  ).map((name) =>
    createListItem('interests', { name: name.charAt(0).toLocaleUpperCase('vi') + name.slice(1) }),
  );

  // Công ty / trường không có trong file: tô vàng để người dùng kiểm tra (vẫn giữ trong CV)
  if (layer.available) {
    work.forEach((w, i) => {
      if (w.name && wordCoverage(layer, w.name) < 0.8)
        flag(`work.${i}.name`, w.name, 'Không tìm thấy trong file');
    });
    education.forEach((e, i) => {
      if (e.institution && wordCoverage(layer, e.institution) < 0.8) {
        flag(`education.${i}.institution`, e.institution, 'Không tìm thấy trong file');
      }
    });
  }

  const cvInput: CvInput = {
    language,
    basics,
    work,
    education,
    skills,
    languages,
    certificates,
    awards,
    projects,
    activities,
    interests,
  };
  const parsed = CvSchema.safeParse(cvInput);
  let cv: Cv;
  if (parsed.success) cv = parsed.data;
  else {
    // Lưới an toàn: bỏ các mục không hợp lệ thay vì làm hỏng cả kết quả
    const bad = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
    for (const key of bad) {
      warn('FIELD_DROPPED', 'Một số thông tin không hợp lệ đã được bỏ qua.', key);
      delete (cvInput as Record<string, unknown>)[key];
    }
    cv = CvSchema.parse(cvInput);
  }

  // Trường model tự báo chưa chắc: tô vàng nếu giá trị đang nằm trong CV
  for (const item of output.uncertainFields) {
    const field = mapModelPath(item.field);
    if (uncertain.some((u) => u.field === field)) continue;
    const value = getAtPath(cv, field);
    if (typeof value === 'string' && value.trim()) {
      flag(field, value, line(item.reason, 120) || 'AI chưa chắc chắn');
    }
  }

  return { cv, detectedLanguage: language, warnings, uncertainFields: uncertain, stats };
}
