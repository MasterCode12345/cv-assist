import {
  AdminStatsQuerySchema,
  AdminStatsResponseSchema,
  AiDraftRequestSchema,
  AiDraftResponseSchema,
  AiStatusResponseSchema,
  RewriteBulletsRequestSchema,
  RewriteBulletsResponseSchema,
  SummaryRequestSchema,
  SummaryStreamEventSchema,
  DraftIdSchema,
  DraftInputSchema,
  DraftListResponseSchema,
  DraftSchema,
  ErrorResponseSchema,
  FeedbackRequestSchema,
  HEADERS,
  HealthResponseSchema,
  ImproveTextRequestSchema,
  ImproveTextResponseSchema,
  PARSE_LIMITS,
  ParseResponseSchema,
  ReviewRequestSchema,
  ReviewResponseSchema,
  SkillsRequestSchema,
  SkillsResponseSchema,
  UserIdSchema,
} from '@cv-assist/cv-schema';
import { z } from 'zod';
import { createDocument } from 'zod-openapi';

/*
 * Tài liệu OpenAPI sinh từ schema Zod trong @cv-assist/cv-schema (một nguồn duy nhất).
 * Phục vụ tại GET /api/cv-ai/openapi.json; bản commit ở docs/cv-assist/openapi.json
 * (`npm run openapi:generate`; test sẽ báo nếu file cũ hơn code).
 */

const userHeader = z.object({ [HEADERS.userId]: UserIdSchema });
const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } });
const error = (description: string) => ({ description, content: json(ErrorResponseSchema) });

const aiResponseHeaders = z.object({
  [HEADERS.requestId]: z.uuid().meta({ description: 'Id của request AI (dùng cho /feedback).' }),
  [HEADERS.quotaLimit]: z.string().meta({ description: 'Số lượt AI mỗi ngày.' }),
  [HEADERS.quotaRemaining]: z.string().meta({ description: 'Số lượt còn lại hôm nay.' }),
  [HEADERS.model]: z.string().meta({ description: 'Model thực sự đã tạo ra kết quả.' }),
  [HEADERS.modelFallbackFrom]: z
    .string()
    .optional()
    .meta({ description: 'Chỉ có khi đã tự chuyển model: model ban đầu bị quá tải/hết giờ.' }),
});

const aiErrors = {
  '400': error('VALIDATION_ERROR: dữ liệu không hợp lệ (details.issues).'),
  '401': error('UNAUTHORIZED: thiếu hoặc sai x-api-key.'),
  '413': error('INPUT_TOO_LONG: body quá lớn.'),
  '429': error('RATE_LIMITED: hết lượt trong ngày (details: limit, remaining, resetAt).'),
  '502': error('AI_PROVIDER_ERROR hoặc AI_OUTPUT_INVALID.'),
  '503': error(
    'AI_BUSY: provider quá tải hoặc chạm giới hạn mỗi phút (đã thử lại 2 lần; tác vụ dùng model main đã tự chuyển sang model fast mà vẫn lỗi; có header Retry-After nếu biết) · AI_DISABLED: module AI đang tắt.',
  ),
  '504': error('AI_TIMEOUT: model phản hồi quá lâu.'),
};

const draftNotFound = { '404': error('NOT_FOUND: không có bản nháp này (hoặc của người khác).') };

export function buildOpenApiDocument(): ReturnType<typeof createDocument> {
  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'cv-assist API',
      version: '0.1.0',
      description:
        'Service AI cho trình tạo CV. Mọi request phải có header x-api-key (riêng /admin/* dùng x-admin-key); các route /api/* cần thêm x-user-id. Lỗi luôn có dạng { error: { code, message } } với message tiếng Việt. Chỉ test bằng CV giả khi chưa dùng API key trả phí.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Máy dev' }],
    security: [{ apiKey: [] }],
    components: {
      securitySchemes: {
        apiKey: { type: 'apiKey', in: 'header', name: HEADERS.apiKey },
        adminKey: {
          type: 'apiKey',
          in: 'header',
          name: HEADERS.adminKey,
          description: 'CV_ADMIN_KEY, chỉ cho /admin/*; khác khóa dịch vụ.',
        },
      },
    },
    paths: {
      '/admin/cv-ai/stats': {
        get: {
          summary: 'Thống kê sử dụng (quản trị)',
          description:
            'Chỉ số liệu meta từ cv_ai_requests và cv_ai_feedback, ngày tính theo giờ Việt Nam. Không có nội dung CV hay id người dùng. Chi phí là ƯỚC TÍNH theo bảng giá trong config của api; giá có thể thay đổi. Chưa đặt CV_ADMIN_KEY thì trả 404.',
          security: [{ adminKey: [] }],
          requestParams: { query: AdminStatsQuerySchema },
          responses: {
            '200': { description: 'Số liệu.', content: json(AdminStatsResponseSchema) },
            '400': error('VALIDATION_ERROR: ngày sai, từ ngày sau đến ngày, quá 366 ngày.'),
            '401': error('UNAUTHORIZED: thiếu hoặc sai x-admin-key.'),
            '404': error('NOT_FOUND: chưa bật trang quản trị (chưa đặt CV_ADMIN_KEY).'),
          },
        },
      },
      '/health': {
        get: {
          summary: 'Kiểm tra service và database',
          responses: {
            '200': {
              description: 'Service và database đều ổn.',
              content: json(HealthResponseSchema),
            },
            '401': error('UNAUTHORIZED'),
            '503': { description: 'Database lỗi.', content: json(HealthResponseSchema) },
          },
        },
      },
      '/api/cv-ai/status': {
        get: {
          summary: 'Module AI có đang bật không',
          requestParams: { header: userHeader },
          responses: {
            '200': { description: 'Trạng thái module AI.', content: json(AiStatusResponseSchema) },
            '401': error('UNAUTHORIZED'),
          },
        },
      },
      '/api/cv-ai/skills': {
        post: {
          summary: 'Gợi ý kỹ năng theo ngành, chuyên môn, số năm kinh nghiệm',
          description:
            'Kết quả được cache theo ngành + chuyên môn + nhóm số năm + ngôn ngữ + phiên bản prompt + model. Trúng cache (cached = true) không tính lượt. Kỹ năng đã có (existingSkills) bị loại khỏi kết quả.',
          requestParams: { header: userHeader },
          requestBody: { content: json(SkillsRequestSchema) },
          responses: {
            '200': {
              description: 'Gợi ý kỹ năng theo 3 nhóm.',
              headers: aiResponseHeaders,
              content: json(SkillsResponseSchema),
            },
            ...aiErrors,
          },
        },
      },
      '/api/cv-ai/improve-text': {
        post: {
          summary: 'Cải thiện đoạn văn: sửa lỗi, chuyên nghiệp hơn, ngắn gọn hơn, dịch',
          description:
            'fix và shorten dùng model fast; professional và translate dùng model main, và tự chuyển sang model fast (một lần) nếu model main quá tải hoặc hết giờ. Response cho biết model đã dùng (model, fallbackFrom). Mỗi request chỉ trừ một lượt.',
          requestParams: { header: userHeader },
          requestBody: { content: json(ImproveTextRequestSchema) },
          responses: {
            '200': {
              description: 'Đoạn văn đã cải thiện (chỉ là đề xuất; giao diện không tự ghi đè).',
              headers: aiResponseHeaders,
              content: json(ImproveTextResponseSchema),
            },
            ...aiErrors,
          },
        },
      },
      '/api/cv-ai/draft': {
        post: {
          summary:
            'Gợi ý chức danh, mục tiêu nghề nghiệp, kỹ năng và chứng chỉ (sau "Tiếp tục với AI")',
          description:
            'Model main, tự chuyển sang model fast nếu quá tải/hết giờ. Chỉ là gợi ý: người dùng chọn cái nào thì giao diện mới điền cái đó. Con số trong mục tiêu không có trong input bị thay bằng placeholder [X].',
          requestParams: { header: userHeader },
          requestBody: { content: json(AiDraftRequestSchema) },
          responses: {
            '200': {
              description: 'Các gợi ý.',
              headers: aiResponseHeaders,
              content: json(AiDraftResponseSchema),
            },
            ...aiErrors,
          },
        },
      },
      '/api/cv-ai/summary': {
        post: {
          summary: 'Viết mục tiêu nghề nghiệp (stream)',
          description:
            'Gửi CV rút gọn (toCompactCv: không có thông tin cá nhân). Trả stream NDJSON, mỗi dòng một SummaryStreamEvent: start → delta… → done, hoặc error (AI_INTERRUPTED) nếu bị gián đoạn giữa chừng; khi đó bỏ phần chữ đã nhận và cho thử lại. Lỗi trước chữ đầu tiên trả JSON lỗi như các endpoint khác. Model main lỗi trước chữ đầu tiên thì tự chuyển sang model fast.',
          requestParams: { header: userHeader },
          requestBody: { content: json(SummaryRequestSchema) },
          responses: {
            '200': {
              description: 'Stream NDJSON (application/x-ndjson), mỗi dòng một sự kiện.',
              headers: aiResponseHeaders,
              content: { 'application/x-ndjson': { schema: SummaryStreamEventSchema } },
            },
            ...aiErrors,
          },
        },
      },
      '/api/cv-ai/rewrite-bullets': {
        post: {
          summary: 'Viết lại mô tả kinh nghiệm / dự án thành gạch đầu dòng',
          description:
            'Động từ hành động + việc đã làm + kết quả. Lớp chặn bằng code: con số không có trong input bị thay bằng placeholder [X%] / [X] và hasPlaceholders = true.',
          requestParams: { header: userHeader },
          requestBody: { content: json(RewriteBulletsRequestSchema) },
          responses: {
            '200': {
              description: 'Các gạch đầu dòng đề xuất.',
              headers: aiResponseHeaders,
              content: json(RewriteBulletsResponseSchema),
            },
            ...aiErrors,
          },
        },
      },
      '/api/cv-ai/review': {
        post: {
          summary: 'Kiểm tra CV: điểm (bằng code) và 3–5 góp ý của AI',
          description: [
            'Điểm 0–100 và các mục kiểm tra (`checks`) tính bằng code, giống hệt hàm `reviewCv(cv)` trong @cv-assist/cv-schema (giao diện nên tự chạy hàm này khi người dùng gõ, không tốn lượt).',
            'Endpoint này chỉ gọi khi người dùng bấm "Nhận góp ý từ AI": một lần gọi = một lượt.',
            'AI không chấm điểm. Model chỉ nhận CV đã bỏ họ tên, ngày sinh, giới tính, email, SĐT, địa chỉ, ảnh và đường dẫn.',
            'Lớp kiểm bằng code: `field` phải là một dòng có trong CV (góp ý trỏ sai chỗ bị bỏ); số liệu không có trong CV ở câu ví dụ thành [X%] / [X]; câu ví dụ tự thêm bằng cấp hay loại nơi làm việc bị bỏ.',
          ].join(' '),
          requestParams: { header: userHeader },
          requestBody: { content: json(ReviewRequestSchema) },
          responses: {
            '200': {
              description: 'Điểm, các mục kiểm tra và góp ý của AI.',
              headers: aiResponseHeaders,
              content: json(ReviewResponseSchema),
            },
            ...aiErrors,
          },
        },
      },
      '/api/cv-ai/parse': {
        post: {
          summary: 'Bóc tách CV có sẵn (PDF, DOCX, TXT, PNG, JPG)',
          description: [
            'multipart/form-data: `file` (≤ 5 MB) và `consent=true` (người dùng đã đồng ý cho xử lý dữ liệu).',
            'Loại file xác định bằng magic bytes, không theo đuôi. File chỉ nằm trong bộ nhớ, không lưu xuống đĩa hay database, không log nội dung.',
            'Kết quả KHÔNG tự ghi vào CV: hiện màn xem lại, người dùng chọn Ghi đè / Gộp / Bỏ qua từng mục (applyParsedCv trong @cv-assist/cv-schema).',
            'Email, SĐT, họ tên, địa chỉ được đối chiếu với lớp chữ của file; giá trị đáng ngờ nằm trong uncertainFields với applied = false (không có trong cv).',
            'Một lần bóc tách tính một lượt AI; lỗi file (415, 413, 422) không tính lượt.',
          ].join(' '),
          requestParams: { header: userHeader },
          requestBody: {
            content: {
              'multipart/form-data': {
                schema: z.object({
                  file: z.string().meta({
                    format: 'binary',
                    description: `File CV, tối đa ${PARSE_LIMITS.maxFileBytes / 1024 / 1024} MB.`,
                  }),
                  consent: z.literal('true').meta({
                    description: 'Bắt buộc: người dùng đã tick dòng đồng ý xử lý dữ liệu.',
                  }),
                }),
              },
            },
          },
          responses: {
            '200': {
              description: 'CV bóc tách được, cảnh báo và các trường chưa chắc.',
              headers: aiResponseHeaders,
              content: json(ParseResponseSchema),
            },
            ...aiErrors,
            '400': error('CONSENT_REQUIRED: thiếu consent=true · VALIDATION_ERROR: thiếu file.'),
            '413': error('FILE_TOO_LARGE: file trên 5 MB · INPUT_TOO_LONG: CV quá dài.'),
            '415': error(
              'UNSUPPORTED_FILE: không phải PDF/DOCX/TXT/PNG/JPG; .doc/.rtf/.odt/HEIC có thông báo gợi ý lưu lại (details.reason).',
            ),
            '422': error(
              'FILE_UNREADABLE: file hỏng hoặc có mật khẩu · TOO_MANY_PAGES: quá số trang cho phép.',
            ),
          },
        },
      },
      '/api/cv-ai/feedback': {
        post: {
          summary: 'Ghi nhận người dùng bấm Dùng hay Bỏ một gợi ý',
          requestParams: { header: userHeader },
          requestBody: { content: json(FeedbackRequestSchema) },
          responses: {
            '204': { description: 'Đã ghi nhận.' },
            '400': error('VALIDATION_ERROR'),
            '401': error('UNAUTHORIZED'),
            '404': error('NOT_FOUND: requestId không tồn tại hoặc không thuộc người dùng này.'),
            '503': error('AI_DISABLED'),
          },
        },
      },
      '/api/cv-ai/openapi.json': {
        get: {
          summary: 'Tài liệu OpenAPI này',
          requestParams: { header: userHeader },
          responses: { '200': { description: 'Tài liệu OpenAPI 3.1.' } },
        },
      },
      '/api/cv-drafts': {
        get: {
          summary: '(Demo) Danh sách bản nháp của người dùng',
          requestParams: { header: userHeader },
          responses: {
            '200': { description: 'Danh sách bản nháp.', content: json(DraftListResponseSchema) },
            '401': error('UNAUTHORIZED'),
          },
        },
        post: {
          summary: '(Demo) Tạo bản nháp',
          requestParams: { header: userHeader },
          requestBody: { content: json(DraftInputSchema) },
          responses: {
            '201': { description: 'Đã tạo.', content: json(DraftSchema) },
            '400': error('VALIDATION_ERROR (kể cả khi vượt số bản nháp tối đa).'),
            '401': error('UNAUTHORIZED'),
            '413': error('INPUT_TOO_LONG'),
          },
        },
      },
      '/api/cv-drafts/{id}': {
        get: {
          summary: '(Demo) Lấy một bản nháp',
          requestParams: { header: userHeader, path: z.object({ id: DraftIdSchema }) },
          responses: {
            '200': { description: 'Bản nháp.', content: json(DraftSchema) },
            ...draftNotFound,
          },
        },
        put: {
          summary: '(Demo) Cập nhật bản nháp',
          requestParams: { header: userHeader, path: z.object({ id: DraftIdSchema }) },
          requestBody: { content: json(DraftInputSchema) },
          responses: {
            '200': { description: 'Đã cập nhật.', content: json(DraftSchema) },
            '400': error('VALIDATION_ERROR'),
            ...draftNotFound,
          },
        },
        delete: {
          summary: '(Demo) Xóa bản nháp',
          requestParams: { header: userHeader, path: z.object({ id: DraftIdSchema }) },
          responses: { '204': { description: 'Đã xóa.' }, ...draftNotFound },
        },
      },
    },
  });
}
