/*
 * Động từ hành động mở đầu gạch đầu dòng (mục kiểm tra "bullets.actionVerb").
 * Danh sách vi/en viết thường. Cụm "yếu" (nói nhiệm vụ chứ không nói việc đã làm) không được tính,
 * kể cả khi bắt đầu bằng động từ: "Tham gia…", "Chịu trách nhiệm…", "Responsible for…".
 */

const VI_VERBS = `
xây dựng, triển khai, thực hiện, quản lý, quản trị, điều hành, điều phối, phối hợp, lập, lên kế hoạch,
lên ý tưởng, hoạch định, phân tích, thiết kế, phát triển, tối ưu, cải thiện, cải tiến, nâng cao,
nâng cấp, tăng, giảm, rút ngắn, tiết kiệm, đạt, hoàn thành, vượt, dẫn dắt, chủ trì, tổ chức,
hướng dẫn, đào tạo, huấn luyện, kèm cặp, giảng dạy, dạy, tuyển dụng, phỏng vấn, đánh giá, kiểm tra,
kiểm soát, giám sát, theo dõi, báo cáo, tổng hợp, thống kê, đối chiếu, hạch toán, kê khai,
quyết toán, soạn thảo, soạn, biên soạn, viết, dịch, biên dịch, thuyết trình, trình bày, đề xuất,
tư vấn, đàm phán, thương lượng, ký kết, chốt, bán, tìm kiếm, khai thác, mở rộng, phát hiện,
nghiên cứu, khảo sát, đo lường, chuẩn hóa, tự động hóa, số hóa, chuyển đổi, tích hợp, lập trình,
kiểm thử, vận hành, bảo trì, bảo dưỡng, sửa chữa, khắc phục, xử lý, giải quyết, hỗ trợ, chăm sóc,
tiếp nhận, sản xuất, quay, dựng, chụp, chỉnh sửa, biên tập, sáng tạo, tạo, thiết lập, cấu hình,
cài đặt, chạy, vận động, gây quỹ, thu hút, mang về, góp phần, đóng góp, ra mắt, khởi xướng,
sáng lập, đồng sáng lập, thành lập, tái cấu trúc, sắp xếp, cập nhật, dự báo, định giá, thẩm định,
kiểm toán, rà soát, chuẩn bị, phân bổ, điều chỉnh, tham mưu, đại diện, kết nối, quảng bá,
truyền thông, quảng cáo, tiếp thị, phân phối, kiểm kê, nhập, xuất, giao, vận chuyển, điều độ,
mua, đặt hàng, phê duyệt, duyệt, ban hành, áp dụng, ứng dụng, thi công, lắp đặt, vẽ, mô phỏng,
thử nghiệm, chế tạo, đo, đăng, viết bài, lưu trữ, sàng lọc, chấm, đặt, xây, mở, ghi nhận, đảm bảo,
duy trì, củng cố, rà soát, liên hệ, gọi điện, trực, tiếp đón, thu, chi, quản lý
`;

const EN_VERBS = `
achieve, accelerate, analyse, analyze, architect, assess, assist, audit, automate, boost, build,
coach, collaborate, conduct, consolidate, coordinate, create, cut, decrease, define, deliver,
deploy, design, develop, devise, direct, double, drive, edit, eliminate, enhance, establish,
evaluate, execute, expand, facilitate, forecast, generate, grow, guide, handle, hire, identify,
implement, improve, increase, initiate, integrate, introduce, launch, lead, maintain, manage,
mentor, migrate, monitor, negotiate, onboard, optimise, optimize, organise, organize, oversee,
partner, perform, pioneer, plan, prepare, present, prioritise, prioritize, process, produce,
program, promote, publish, raise, recruit, redesign, reduce, refactor, research, resolve,
restructure, review, revamp, run, save, scale, secure, sell, simplify, source, spearhead,
standardise, standardize, streamline, strengthen, supervise, support, teach, test, train,
transform, triple, troubleshoot, upgrade, win, write, translate, track, report, reconcile, close,
achieve, acquire, author, calculate, compile, configure, convert, deliver, draft, ensure, install,
mobilise, mobilize, model, negotiate, operate, oversee, photograph, prototype, schedule, shoot,
sketch, survey, update, validate, verify
`;

/** Dạng quá khứ bất quy tắc hay gặp. */
const EN_IRREGULAR = `led, built, ran, won, sold, wrote, drove, grew, oversaw, made, taught, cut, set, began, brought, chose, rose, shot, undertook, saw`;

const VI_WEAK = `tham gia, chịu trách nhiệm, phụ trách, được giao, nhiệm vụ, công việc, làm việc, có kinh nghiệm, là`;
const EN_WEAK = `responsible, participated, participate, participating, involved, worked on, work on, working on, tasked, duties, helped, help, was, were`;

/** Trạng từ đứng trước động từ: bỏ qua khi xét ("Chủ động đề xuất…", "Successfully launched…"). */
const VI_ADVERBS = ['chủ động', 'trực tiếp', 'thành công', 'độc lập', 'đồng thời', 'tích cực'];
const EN_ADVERBS = ['successfully', 'independently', 'proactively', 'directly', 'jointly'];

const list = (raw: string) =>
  [
    ...new Set(
      raw
        .split(',')
        .map((item) => item.trim().normalize('NFC'))
        .filter(Boolean),
    ),
  ]
    // Cụm dài xét trước ("lên kế hoạch" trước "lên")
    .sort((a, b) => b.length - a.length);

const VI_VERB_LIST = list(VI_VERBS);
const EN_VERB_SET = new Set(list(EN_VERBS));
const EN_IRREGULAR_SET = new Set(list(EN_IRREGULAR));
const VI_WEAK_LIST = list(VI_WEAK);
const EN_WEAK_LIST = list(EN_WEAK);

/** Chuẩn hóa đầu gạch đầu dòng: chữ thường, bỏ ký hiệu đầu dòng, dấu câu và khoảng trắng thừa. */
function head(text: string): string {
  return text
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .replace(/^[\s\-–—•●▪◦*+·>✓✔➢➤►▶❖♦◆■○◇→\d.)]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `text` bắt đầu bằng cụm `phrase` trọn từ (không dính chữ phía sau). */
function startsWithPhrase(text: string, phrase: string): boolean {
  if (!text.startsWith(phrase)) return false;
  const next = text.charAt(phrase.length);
  return next === '' || !/[\p{L}\p{N}]/u.test(next);
}

function stripAdverb(text: string, adverbs: readonly string[]): string {
  const adverb = adverbs.find((a) => startsWithPhrase(text, a));
  return adverb ? text.slice(adverb.length).replace(/^[\s,]+/, '') : text;
}

/** Các dạng gốc có thể của một động từ tiếng Anh: "managed" → manage, "leads" → lead… */
function englishStems(word: string): string[] {
  const stems = [word];
  if (word.endsWith('ied')) stems.push(`${word.slice(0, -3)}y`);
  if (word.endsWith('ed')) stems.push(word.slice(0, -2), word.slice(0, -1));
  if (word.endsWith('ing')) stems.push(word.slice(0, -3), `${word.slice(0, -3)}e`);
  if (word.endsWith('es')) stems.push(word.slice(0, -2));
  if (word.endsWith('s')) stems.push(word.slice(0, -1));
  // "planned" → "plan", "ran" giữ nguyên
  if (/(.)\1ed$/.test(word)) stems.push(word.slice(0, -3));
  return stems;
}

export type ActionVerbResult = 'verb' | 'weak' | 'none';

/**
 * Gạch đầu dòng mở đầu bằng động từ hành động hay không (xét cả danh sách vi và en, vì một gạch có
 * thể viết khác ngôn ngữ CV; chuyện đó do mục "text.language" báo).
 * - 'weak': mở đầu bằng cụm yếu ("Tham gia…", "Responsible for…");
 * - 'none': không nhận ra động từ (thường là danh từ: "Doanh số tăng…", "Báo cáo tuần…" vẫn tính
 *   là động từ "báo cáo").
 */
export function classifyBulletStart(text: string): ActionVerbResult {
  const start = head(text);
  if (!start) return 'none';
  if (VI_WEAK_LIST.some((w) => startsWithPhrase(start, w))) return 'weak';
  if (EN_WEAK_LIST.some((w) => startsWithPhrase(start, w))) return 'weak';

  const vi = stripAdverb(start, VI_ADVERBS);
  if (VI_VERB_LIST.some((v) => startsWithPhrase(vi, v))) return 'verb';

  const en = stripAdverb(start, EN_ADVERBS);
  const word = /^[a-z]+/.exec(en)?.[0] ?? '';
  if (!word) return 'none';
  if (EN_WEAK_LIST.includes(word)) return 'weak';
  if (EN_IRREGULAR_SET.has(word)) return 'verb';
  if (englishStems(word).some((stem) => EN_VERB_SET.has(stem))) return 'verb';
  // Động từ quá khứ có quy tắc không nằm trong danh sách ("Spearheaded", "Digitised")
  if (word.length >= 5 && word.endsWith('ed')) return 'verb';
  return 'none';
}
