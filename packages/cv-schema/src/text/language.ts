import type { Language } from '../enums.js';

/*
 * Nhận diện ngôn ngữ nội dung CV (vi/en) từ lớp chữ, không cần thư viện:
 * - tỉ lệ từ có chữ cái/dấu riêng của tiếng Việt (ă â đ ê ô ơ ư và dấu thanh);
 * - từ dừng phổ biến của mỗi ngôn ngữ (kể cả tiếng Việt gõ không dấu).
 */

/** Chữ cái/dấu chỉ có trong tiếng Việt (không gồm chữ Latin cơ bản). */
const VI_CHARS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu;

const EN_STOPWORDS = new Set(
  'the and of to in with for a an on at is are as by from my i was were be have has this that our will responsible experience skills'.split(
    ' ',
  ),
);

/** Tiếng Việt gõ không dấu: các âm tiết rất hay gặp trong CV. */
const VI_PLAIN = new Set(
  'toi va cua cac nhung voi trong cho duoc la khong tai nam kinh nghiem cong ty viec lam ky nang muc tieu hoc van nhan vien quan ly'.split(
    ' ',
  ),
);

/**
 * 'vi' | 'en'; null nếu quá ít chữ để kết luận (dưới 8 từ).
 * Tên riêng có dấu trong CV tiếng Anh ("Phạm Minh Châu") không đủ để đổi kết quả.
 */
export function detectLanguage(text: string): Language | null {
  const words = text
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length > 0);
  if (words.length < 8) return null;

  const viMarked = words.filter((w) => VI_CHARS.test(w)).length / words.length;
  const en = words.filter((w) => EN_STOPWORDS.has(w)).length / words.length;
  const viPlain = words.filter((w) => VI_PLAIN.has(w)).length / words.length;

  if (viMarked >= 0.15) return 'vi';
  if (viPlain >= 0.12 && en < 0.04) return 'vi';
  return 'en';
}
