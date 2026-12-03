import 'server-only';
import { DraftSchema, type Draft } from '@cv-assist/cv-schema';
import { cookies } from 'next/headers';
import { DEMO_USER_COOKIE, apiFetch, isValidDemoUserId } from './api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Đọc bản nháp của người dùng ẩn danh hiện tại; null nếu không có (hoặc của người khác). */
export async function loadDraft(id: string): Promise<Draft | null> {
  if (!UUID.test(id)) return null;
  const userId = (await cookies()).get(DEMO_USER_COOKIE)?.value;
  if (!isValidDemoUserId(userId)) return null;
  const res = await apiFetch(`/api/cv-drafts/${id}`, { userId });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Không đọc được bản nháp (HTTP ${res.status}).`);
  return DraftSchema.parse(await res.json());
}
