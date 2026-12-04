import {
  PARSE_FILE_MESSAGES,
  PARSE_FORM_FIELDS,
  PARSE_LIMITS,
  ParseResponseSchema,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import multer from 'multer';
import { TASK_TIMEOUTS } from '../../ai/timeouts.js';
import { AppError } from '../../lib/errors.js';
import { parsePrompt } from '../../prompts/index.js';
import { setQuotaHeaders } from '../../services/quota.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from '../ai-request.js';
import type { FeatureDeps } from '../deps.js';
import { extractDocument } from './extract.js';
import { requireSupportedFile } from './file-type.js';
import { buildParsedCv } from './postprocess.js';
import { checkChargedResponse } from '../respond.js';

/*
 * POST /api/cv-ai/parse (multipart): file (≤ 5 MB) + consent=true.
 * File chỉ nằm trong bộ nhớ (multer.memoryStorage), không ghi xuống đĩa hay database,
 * bị xóa trắng ngay khi xử lý xong. Không log nội dung CV: chỉ loại file, dung lượng và các con số đếm.
 * Một lần bóc tách = một lượt AI; lỗi file (sai loại, quá lớn, quá nhiều trang…) không tốn lượt.
 */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: PARSE_LIMITS.maxFileBytes,
    files: 1,
    fields: 4,
    fieldSize: 1024,
    parts: 6,
  },
}).single(PARSE_FORM_FIELDS.file);

/** Nhận multipart vào bộ nhớ; lỗi của multer đổi sang mã lỗi chung. */
export const parseUpload: RequestHandler = (req, res, next) => {
  upload(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        next(new AppError('FILE_TOO_LARGE', PARSE_FILE_MESSAGES.tooLarge));
        return;
      }
      next(
        new AppError(
          'VALIDATION_ERROR',
          'Chỉ gửi một file CV trong trường "file" và trường "consent".',
          {
            reason: error.code,
          },
        ),
      );
      return;
    }
    next(new AppError('VALIDATION_ERROR', 'Không đọc được dữ liệu tải lên.'));
  });
};

export function parseHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước parseHandler.');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const buffer = req.file?.buffer;
    if (body[PARSE_FORM_FIELDS.consent] !== 'true') {
      buffer?.fill(0); // chưa đồng ý thì không đọc, xóa trắng ngay
      throw new AppError('CONSENT_REQUIRED');
    }
    if (!buffer || buffer.length === 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Chưa có file CV. Hãy chọn file PDF, DOCX, TXT, PNG hoặc JPG.',
      );
    }

    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    let modelBytes: Uint8Array | null = null;
    try {
      const detected = requireSupportedFile(buffer);
      const document = await extractDocument(buffer, detected.kind, {
        maxPages: deps.parseMaxPages,
        ...(detected.text !== undefined ? { text: detected.text } : {}),
      });
      const input = document.modelInput;
      if (input.type === 'file') modelBytes = input.data;
      useModel(res, ai, parsePrompt.tier);

      const reservation = await deps.quota.reserve(userId);
      setQuotaHeaders(res, reservation.limit, reservation.remaining);
      let result;
      let parsed;
      try {
        result = await ai.generateStructured({
          tier: parsePrompt.tier,
          thinking: parsePrompt.thinking,
          schema: parsePrompt.schema,
          ...TASK_TIMEOUTS.parse,
          ...parsePrompt.build(
            input.type === 'text'
              ? { kind: document.kind, text: { format: input.format, value: input.text } }
              : { kind: document.kind },
          ),
          ...(input.type === 'file'
            ? { files: [{ data: input.data, mediaType: input.mediaType }] }
            : {}),
        });
        parsed = buildParsedCv(result.output, document);
      } catch (error) {
        await deps.quota.release(reservation);
        throw error;
      }

      deps.logger.info('cv_ai_output_cleaned', {
        requestId,
        feature: 'parse',
        fileKind: document.kind,
        fileBytes: buffer.length,
        pages: document.pages,
        hasTextLayer: document.hasTextLayer,
        removedCharacters: parsed.stats.removedCharacters,
        unwrappedFields: parsed.stats.unwrappedFields,
        withheldFields: parsed.stats.withheldFields,
        warnings: parsed.warnings.length,
      });
      const payload = await checkChargedResponse(deps, reservation, ParseResponseSchema, {
        requestId,
        cv: parsed.cv,
        detectedLanguage: parsed.detectedLanguage,
        warnings: parsed.warnings,
        uncertainFields: parsed.uncertainFields,
        source: {
          kind: document.kind,
          pages: document.pages,
          hasTextLayer: document.hasTextLayer,
        },
        model: result.modelId,
        fallbackFrom: result.fallbackFrom,
      });
      await recordAiRequest(res, deps, {
        status: 'success',
        usage: result.usage,
        attempts: result.attempts,
        model: result.modelId,
        fallbackFrom: result.fallbackFrom,
      });
      setModelHeaders(res, result.modelId, result.fallbackFrom);
      res.json(payload);
    } finally {
      // Xóa trắng nội dung file trong bộ nhớ ngay khi xong (kể cả khi lỗi)
      buffer.fill(0);
      modelBytes?.fill(0);
    }
  };
}
