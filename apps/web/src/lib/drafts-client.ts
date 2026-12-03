import {
  DraftSchema,
  ERROR_MESSAGES_VI,
  ErrorResponseSchema,
  type Cv,
  type Draft,
} from '@cv-assist/cv-schema';

/* Lưu / cập nhật bản nháp qua BFF (/api/cv-drafts). Lỗi trả về Error với câu tiếng Việt. */

async function send(path: string, init: RequestInit): Promise<Draft> {
  let res: Response;
  try {
    res = await fetch(`/api/cv-drafts${path}`, {
      ...init,
      headers: { 'content-type': 'application/json' },
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = ErrorResponseSchema.safeParse(body);
    throw new Error(parsed.success ? parsed.data.error.message : ERROR_MESSAGES_VI.INTERNAL_ERROR);
  }
  return DraftSchema.parse(body);
}

/** Tên bản nháp: họ tên, chức danh hoặc chuyên môn. */
export function draftTitle(cv: Cv): string {
  return (cv.basics.name || cv.basics.label || cv.target.specialization || 'Bản nháp CV').slice(
    0,
    100,
  );
}

export const createDraft = (cv: Cv) =>
  send('', { method: 'POST', body: JSON.stringify({ title: draftTitle(cv), cv }) });

export const updateDraft = (id: string, cv: Cv) =>
  send(`/${id}`, { method: 'PUT', body: JSON.stringify({ title: draftTitle(cv), cv }) });
