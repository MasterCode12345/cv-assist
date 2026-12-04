import type {
  LanguageModelV4CallOptions,
  LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart,
} from '@ai-sdk/provider';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { MOCK_PARSED_CV } from './mock-parse.js';

/*
 * Provider GIẢ LẬP (CV_AI_PROVIDER=mock): trả nội dung mẫu cố định, không gọi mạng, không cần key.
 * Chỉ để phát triển giao diện và chạy thử trọn luồng trên trình duyệt mà không tốn lượt gọi
 * model thật. Nhận ra tác vụ qua nội dung prompt (test kiểm tra mọi endpoint chạy được với mock).
 */

const USAGE = {
  inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
};

function promptText(options: LanguageModelV4CallOptions): string {
  return options.prompt
    .map((message) =>
      typeof message.content === 'string'
        ? message.content
        : message.content.map((part) => ('text' in part ? part.text : '')).join(''),
    )
    .join('\n');
}

function userData(prompt: string): string {
  return /<user_data>\n([\s\S]*?)\n<\/user_data>/.exec(prompt)?.[1] ?? '';
}

function field(data: string, name: string): string {
  return new RegExp(`${name}: (.*)`).exec(data)?.[1]?.trim() ?? '';
}

const isEnglish = (prompt: string) =>
  prompt.includes('Write in clear, natural, professional English');

/** Nội dung mẫu cho tác vụ trả JSON (Output.object). */
function mockJson(prompt: string): unknown {
  const data = userData(prompt);
  const en = isEnglish(prompt);
  const specialization = field(data, 'Specialization') || (en ? 'Specialist' : 'Chuyên viên');

  // /parse: CV mẫu có cố ý ba lỗi a, b, c (xem mock-parse.ts)
  if (prompt.includes('You extract the content of an existing CV')) return MOCK_PARSED_CV;

  // /review: cố ý có một số bịa (25%), một góp ý trỏ vào email (thông tin cá nhân) và một góp ý
  // trỏ vào trường không có, để thấy code đổi số thành [X%] và bỏ hai góp ý kia
  if (prompt.includes('Review the CV in <user_data>')) {
    const paths = [...data.matchAll(/^\[([\w.]+)\] /gm)].map((m) => m[1] ?? '');
    const bullet = paths.find((p) => /\.highlights\.\d+$/.test(p));
    const suggestions = [
      bullet && {
        field: bullet,
        message: 'Gạch này mới nêu việc đã làm, chưa có kết quả. Hãy thêm kết quả đo được.',
        example: en
          ? 'Optimised the weekly reporting process, cutting preparation time by 25%'
          : 'Tối ưu quy trình làm báo cáo tuần, giảm 25% thời gian chuẩn bị',
      },
      paths.includes('basics.summary') && {
        field: 'basics.summary',
        message:
          'Mục tiêu nghề nghiệp còn chung chung. Hãy nêu rõ vị trí muốn ứng tuyển và thế mạnh nổi bật nhất.',
        example: en
          ? 'Specialist with hands-on experience in [key area], aiming for a [target role] position.'
          : 'Nhân sự có kinh nghiệm thực tế về [lĩnh vực chính], mong muốn ứng tuyển vị trí [vị trí mục tiêu].',
      },
      {
        field: 'basics.email',
        message: 'Nên dùng email có họ tên để chuyên nghiệp hơn.',
        example: '',
      },
      {
        field: 'work.9.highlights.0',
        message: 'Góp ý cho một kinh nghiệm không có trong CV.',
        example: '',
      },
      {
        field: 'skills',
        message:
          'Nếu bạn đã dùng công cụ quản lý công việc (Jira, Trello…), hãy thêm vào mục Kỹ năng.',
        example: '',
      },
    ].filter(Boolean);
    return { suggestions };
  }
  if (prompt.includes('career objective drafts')) {
    return {
      titles: en
        ? [specialization, `Senior ${specialization}`, `${specialization} Executive`]
        : [
            specialization,
            `Chuyên viên ${specialization.toLowerCase()}`,
            `Nhân viên ${specialization.toLowerCase()}`,
          ],
      summaries: en
        ? [
            `${specialization} with hands-on experience in [key area]. Strong at organising work and delivering accurate results on time. Looking to contribute to [company name] and grow into a senior role.`,
            `Detail-oriented ${specialization.toLowerCase()} who enjoys solving practical problems. Seeking a role where I can apply my skills in [key area] and keep learning.`,
          ]
        : [
            // Cố ý tự thêm bằng cấp để thấy lớp chặn bằng cấp/trường học bỏ phương án này
            `Cử nhân ${specialization} với nền tảng vững chắc, mong muốn phát triển tại [tên công ty].`,
            `${specialization} có kinh nghiệm thực tế trong [lĩnh vực chính]. Làm việc cẩn thận, đúng hạn và chủ động phối hợp với các bộ phận. Mong muốn đóng góp cho [tên công ty] và phát triển lên vị trí cao hơn.`,
            `Ứng viên ${specialization.toLowerCase()} yêu thích công việc chi tiết, có khả năng học hỏi nhanh. Mong muốn được áp dụng kiến thức về [lĩnh vực chính] và tiếp tục nâng cao chuyên môn.`,
            `${specialization} định hướng kết quả, quen làm việc với số liệu và quy trình. Mục tiêu là trở thành nhân sự nòng cốt của bộ phận trong [số năm] năm tới.`,
          ],
      professional: [
        'Lập kế hoạch công việc',
        'Phân tích số liệu',
        'Báo cáo định kỳ',
        'Quản lý hồ sơ',
      ],
      tools: ['Excel', 'Google Sheets', 'Microsoft Word'],
      // "Kỹ năng …" để thấy code bỏ tiền tố thừa
      soft: ['Giao tiếp', 'Làm việc nhóm', 'Kỹ năng giải quyết vấn đề'],
      certifications: [
        {
          name: en ? 'Microsoft Office Specialist (MOS)' : 'Chứng chỉ tin học MOS',
          issuer: 'Microsoft',
        },
        { name: 'IELTS', issuer: 'British Council / IDP' },
      ],
    };
  }
  if (prompt.includes('Suggest skills')) {
    return {
      professional: [
        'Lập kế hoạch công việc',
        'Phân tích số liệu',
        'Báo cáo định kỳ',
        'Quản lý hồ sơ',
        specialization,
      ],
      tools: ['Excel', 'Google Sheets', 'Microsoft Word', 'Excel nâng cao'],
      soft: ['Giao tiếp', 'Làm việc nhóm', 'Quản lý thời gian'],
    };
  }
  if (prompt.includes('CV bullet points')) {
    const description = data.split('\nDescription:\n')[1] ?? data;
    const sentences = description
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim().replace(/[.]+$/, ''))
      .filter(Boolean)
      .slice(0, 4);
    const bullets = sentences.map((s) =>
      en ? `Handled ${s}` : `Thực hiện ${s.charAt(0).toLowerCase()}${s.slice(1)}`,
    );
    // Câu cuối cố ý có số không có trong input để thấy lớp chặn số liệu hoạt động
    bullets.push(
      en ? 'Improved team efficiency by 30%' : 'Nâng hiệu quả công việc của nhóm thêm 30%',
    );
    return { bullets };
  }
  // /match bước 1: trích yêu cầu từ tin tuyển dụng bằng cách dò từ khóa có sẵn. Cố ý đưa một yêu cầu
  // về tuổi/giới tính vào danh sách kỹ năng và thêm một kỹ năng KHÔNG có trong tin, để thấy code
  // tách yêu cầu không công bằng và bỏ từ khóa không có căn cứ.
  if (prompt.includes('Extract its concrete, checkable requirements'))
    return mockJobRequirements(data);
  // /match bước 3: mục tiêu nghề nghiệp theo vị trí. Cố ý viết sai để thấy các lớp kiểm của code:
  // số năm sai ("7 năm", code đổi thành số năm của CV), số không có trong CV ("40 dự án" → [X]) và
  // nối "A và B và C" (code đổi thành "A, B và C").
  if (prompt.includes('Write a new career objective')) {
    const title = field(data, 'Target position').replace(/^\(not stated\)$/, '');
    const matched = field(data, 'Requirements the CV already shows')
      .split(', ')
      .filter((s) => s && s !== '(none)')
      .slice(0, 3);
    const skills = matched.join(en ? ' and ' : ' và ') || (en ? 'core tools' : 'các công cụ chính');
    return {
      summary: en
        ? `Professional with 7 years of hands-on work using ${skills}, seeking the ${title || 'advertised'} position. Contributed to more than 40 projects, committed to accurate, on-time work and clear reporting for [company name].`
        : `Ứng viên có 7 năm làm việc thực tế với ${skills}, mong muốn đảm nhận vị trí ${title || 'đang tuyển'}. Đã tham gia hơn 40 dự án, làm việc cẩn thận, đúng hạn và báo cáo rõ ràng, sẵn sàng đóng góp cho [tên công ty].`,
    };
  }
  // /translate-cv: thêm tiền tố "(EN) " / "(VI) "; tên ngắn (Excel, MISA) giữ nguyên; cố ý đổi con số
  // ở ô đầu tiên có số để thấy code giữ bản gốc của ô đó
  if (prompt.includes('holds a JSON object from one CV')) {
    let items: Array<{ id: string; text: string }> = [];
    try {
      items = (JSON.parse(data) as { items: Array<{ id: string; text: string }> }).items;
    } catch {
      items = [];
    }
    let changedNumber = false;
    return {
      items: items.map(({ id, text }) => {
        if (/^[A-Z][\w.+#-]*$/.test(text.trim())) return { id, text };
        let translated = `${en ? '(EN)' : '(VI)'} ${text}`;
        if (!changedNumber && /\d/.test(text)) {
          changedNumber = true;
          translated = translated.replace(/\d+/, (n) => String(Number(n) + 1));
        }
        return { id, text: translated };
      }),
    };
  }
  // /improve-text
  const text = data;
  if (prompt.includes('Translate the text')) return { text: en ? `(EN) ${text}` : `(VI) ${text}` };
  if (prompt.includes('clearly shorter')) return { text: text.split(/(?<=[.!?])\s+/)[0] ?? text };
  if (prompt.includes('reads professionally'))
    return { text: `${text} (đã viết lại theo văn phong chuyên nghiệp – giả lập)` };
  return { text };
}

const JOB_VOCABULARY = [
  'React',
  'TypeScript',
  'Next.js',
  'GraphQL',
  'Git',
  'Excel',
  'MISA',
  'Power BI',
  'SQL',
  'Word',
  'Google Sheets',
  'Báo cáo thuế',
  'Báo cáo tài chính',
  'Kế toán tổng hợp',
  'Đối chiếu công nợ',
  'Python',
  'Tableau',
  'Figma',
  'Đàm phán',
  'Giao tiếp',
  'Data analysis',
  'Financial reporting',
  'Stakeholder management',
];
const PREFERRED_LINE = /ưu tiên|lợi thế|preferred|nice to have|a plus|bonus/i;
const UNFAIR_LINE = /tuổi|giới tính|ngoại hình|chiều cao|\bage\b|gender|married/i;

/** Yêu cầu giả lập của tin tuyển dụng (xem mockJson). */
function mockJobRequirements(jobText: string) {
  const lines = jobText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const required: Array<{ name: string; aliases: string[] }> = [];
  const preferred: Array<{ name: string; aliases: string[] }> = [];
  const lower = (value: string) => value.toLowerCase();
  for (const name of JOB_VOCABULARY) {
    const line = lines.find((l) => lower(l).includes(lower(name)));
    if (!line) continue;
    const item = { name, aliases: name === 'Excel' ? ['Microsoft Excel'] : [] };
    (PREFERRED_LINE.test(line) ? preferred : required).push(item);
  }
  const unfair = lines.find((l) => UNFAIR_LINE.test(l));
  if (unfair) required.push({ name: unfair.replace(/^[-•*]\s*/, '').slice(0, 60), aliases: [] });
  required.push({ name: 'Blockchain', aliases: [] });
  const titleLine = lines.find((l) => /^(?:vị trí|chức danh|position|job title)\s*:/i.test(l));
  const years = /(\d+)\s*(?:\+\s*)?(?:năm|years?)/i.exec(jobText);
  const level = /thạc sĩ|master/i.test(jobText)
    ? 'master'
    : /đại học|bachelor|university/i.test(jobText)
      ? 'bachelor'
      : /cao đẳng|college/i.test(jobText)
        ? 'college'
        : 'none';
  const fields = ['Kế toán', 'Tài chính', 'Kiểm toán', 'Accounting', 'Finance'].filter((f) =>
    lines.some((l) => /chuyên ngành|major|degree in/i.test(l) && l.includes(f)),
  );
  const languages: Array<{ language: string; level: string }> = [];
  if (/tiếng anh|english/i.test(jobText)) {
    const cert = /(?:TOEIC|IELTS)\s*[\d.]+/i.exec(jobText)?.[0] ?? '';
    languages.push({ language: /tiếng anh/i.test(jobText) ? 'Tiếng Anh' : 'English', level: cert });
  }
  return {
    jobTitle: (titleLine?.split(':')[1] ?? lines[0] ?? '').trim().slice(0, 80),
    requiredSkills: required,
    preferredSkills: preferred,
    minYearsOfExperience: years ? Number(years[1]) : 0,
    educationLevel: level,
    educationFields: fields,
    languages,
    excluded: [],
  };
}

function mockSummary(prompt: string): string {
  return isEnglish(prompt)
    ? 'Results-driven professional with practical experience in [key area]. Known for accuracy, reliability and clear communication with stakeholders. Seeking to contribute to [company name] while growing toward a senior role.'
    : 'Ứng viên có kinh nghiệm thực tế trong [lĩnh vực chính], làm việc cẩn thận và đúng hạn. Có khả năng phối hợp tốt với các bộ phận và chủ động học hỏi công cụ mới. Mong muốn đóng góp cho [tên công ty] và phát triển lên vị trí cao hơn.';
}

export function createMockLanguageModel(modelId: string): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    provider: 'mock',
    modelId,
    doGenerate: async (options): Promise<LanguageModelV4GenerateResult> => ({
      content: [{ type: 'text', text: JSON.stringify(mockJson(promptText(options))) }],
      finishReason: { unified: 'stop', raw: 'STOP' },
      usage: USAGE,
      warnings: [],
    }),
    doStream: async (options) => {
      const words = mockSummary(promptText(options)).split(/(?<= )/);
      const chunks: LanguageModelV4StreamPart[] = [
        { type: 'stream-start', warnings: [] },
        { type: 'text-start', id: 't1' },
        ...words.map((delta): LanguageModelV4StreamPart => ({
          type: 'text-delta',
          id: 't1',
          delta,
        })),
        { type: 'text-end', id: 't1' },
        { type: 'finish', finishReason: { unified: 'stop', raw: 'STOP' }, usage: USAGE },
      ];
      return { stream: simulateReadableStream({ chunks, chunkDelayInMs: 40 }) };
    },
  });
}
