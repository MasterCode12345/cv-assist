import type { AiFeature, Cv, DraftInput } from '@cv-assist/cv-schema';
import type { AiRequestStatus } from '../db/schema.js';

/*
 * Interface của lớp lưu trữ. Bản chạy thật dùng Postgres (pg-stores.ts);
 * unit test dùng bản trong bộ nhớ (test/helpers/memory-stores.ts).
 */

/** Danh sách tính năng AI nằm trong @cv-assist/cv-schema (dùng chung với trang thống kê). */
export { AI_FEATURES, type AiFeature } from '@cv-assist/cv-schema';

/** Một dòng cv_ai_requests. Chỉ có thông tin meta, không có nội dung CV. */
export interface AiRequestRow {
  id: string;
  userId: string;
  feature: AiFeature;
  provider: string | null;
  /** Model thực sự đã dùng. */
  model: string | null;
  /** Model ban đầu khi đã tự chuyển model (main → fast); null nếu không chuyển. */
  fallbackFrom: string | null;
  promptVersion: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number | null;
  status: AiRequestStatus;
  errorCode: string | null;
  /** Dữ liệu thử nghiệm (provider mock; x-user-id smoke-/eval-/e2e-), không tính vào thống kê. */
  isTest: boolean;
}

export interface RequestLogStore {
  insert(row: AiRequestRow): Promise<void>;
  /** true nếu request tồn tại và thuộc về người dùng này. */
  isOwnedBy(requestId: string, userId: string): Promise<boolean>;
}

export interface QuotaStore {
  /**
   * Tăng bộ đếm của (userId, day) nếu còn dưới `limit`, trong MỘT câu lệnh nguyên tử.
   * Trả về số đếm mới, hoặc null nếu đã hết lượt.
   */
  reserve(userId: string, day: string, limit: number): Promise<number | null>;
  /** Hoàn lại một lượt (không xuống dưới 0). */
  release(userId: string, day: string): Promise<void>;
  current(userId: string, day: string): Promise<number>;
}

export interface CacheEntry {
  key: string;
  feature: AiFeature;
  params: Record<string, unknown>;
  result: unknown;
  promptVersion: string;
}

export interface CacheStore {
  /** Lấy kết quả còn hạn và tăng hit_count; null nếu không có hoặc đã quá `maxAgeDays`. */
  hit(key: string, maxAgeDays: number): Promise<unknown | null>;
  /** Ghi mới hoặc ghi đè (đặt lại hit_count và created_at). */
  set(entry: CacheEntry): Promise<void>;
}

export interface FeedbackStore {
  insert(row: {
    requestId: string;
    userId: string;
    accepted: boolean;
    item: string | null;
  }): Promise<void>;
}

export interface StoredDraft {
  id: string;
  title: string;
  cv: Cv;
  createdAt: Date;
  updatedAt: Date;
}

export interface DraftStore {
  list(userId: string): Promise<StoredDraft[]>;
  get(userId: string, id: string): Promise<StoredDraft | null>;
  count(userId: string): Promise<number>;
  create(userId: string, input: DraftInput): Promise<StoredDraft>;
  update(userId: string, id: string, input: DraftInput): Promise<StoredDraft | null>;
  remove(userId: string, id: string): Promise<boolean>;
}

export interface Stores {
  requestLog: RequestLogStore;
  quota: QuotaStore;
  cache: CacheStore;
  feedback: FeedbackStore;
  drafts: DraftStore;
}
