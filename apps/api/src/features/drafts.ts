import {
  DRAFTS_PER_USER_MAX,
  DraftIdSchema,
  DraftInputSchema,
  DraftListResponseSchema,
  DraftSchema,
  upgradeLegacyCv,
  type Draft,
} from '@cv-assist/cv-schema';
import express, { type Router } from 'express';
import { AppError } from '../lib/errors.js';
import type { StoredDraft } from '../services/stores.js';
import type { FeatureDeps } from './deps.js';
import { checkResponse, checkServerData } from './respond.js';

/** Bản nháp có thể chứa ảnh đại diện dạng data URL (~400 KB) nên body được phép lớn hơn. */
export const DRAFT_BODY_LIMIT = '1mb';

// Bản nháp đọc từ database: sai schema là lỗi phía server (500), không phải lỗi người gửi (400)
const toDraft = (draft: StoredDraft): Draft =>
  checkServerData(DraftSchema, {
    id: draft.id,
    title: draft.title,
    // Bản nháp lưu trước Phase 2 có thể còn nhóm kỹ năng "language" cũ
    cv: upgradeLegacyCv(draft.cv),
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
  });

const parseId = (value: unknown): string => {
  const parsed = DraftIdSchema.safeParse(value);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'Không tìm thấy bản nháp.');
  return parsed.data;
};

const notFound = () => new AppError('NOT_FOUND', 'Không tìm thấy bản nháp.');

/** /api/cv-drafts: lưu bản nháp cho bản demo. Mỗi người dùng chỉ thấy bản nháp của mình. */
export function createDraftsRouter(deps: Pick<FeatureDeps, 'stores'>): Router {
  const router = express.Router();
  const drafts = deps.stores.drafts;
  router.use(express.json({ limit: DRAFT_BODY_LIMIT }));

  router.get('/', async (_req, res) => {
    const list = await drafts.list(res.locals.userId ?? '');
    res.json(
      checkResponse(DraftListResponseSchema, {
        drafts: list.map((d) => ({
          id: d.id,
          title: d.title,
          language: d.cv.language ?? 'vi',
          template: d.cv.template ?? 'modern',
          updatedAt: d.updatedAt.toISOString(),
        })),
      }),
    );
  });

  router.post('/', async (req, res) => {
    const userId = res.locals.userId ?? '';
    const input = DraftInputSchema.parse(req.body);
    if ((await drafts.count(userId)) >= DRAFTS_PER_USER_MAX) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Bạn chỉ được lưu tối đa ${DRAFTS_PER_USER_MAX} bản nháp. Hãy xóa bớt bản nháp cũ.`,
      );
    }
    res.status(201).json(toDraft(await drafts.create(userId, input)));
  });

  router.get('/:id', async (req, res) => {
    const draft = await drafts.get(res.locals.userId ?? '', parseId(req.params.id));
    if (!draft) throw notFound();
    res.json(toDraft(draft));
  });

  router.put('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const input = DraftInputSchema.parse(req.body);
    const draft = await drafts.update(res.locals.userId ?? '', id, input);
    if (!draft) throw notFound();
    res.json(toDraft(draft));
  });

  router.delete('/:id', async (req, res) => {
    if (!(await drafts.remove(res.locals.userId ?? '', parseId(req.params.id)))) throw notFound();
    res.status(204).end();
  });

  return router;
}
