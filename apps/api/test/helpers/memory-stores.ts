import { randomUUID } from 'node:crypto';
import type { AiRequestRow, CacheEntry, StoredDraft, Stores } from '../../src/services/stores.js';

export interface MemoryData {
  requests: AiRequestRow[];
  cache: Map<string, CacheEntry & { hitCount: number; createdAt: Date }>;
  usage: Map<string, number>;
  feedback: Array<{ requestId: string; userId: string; accepted: boolean; item: string | null }>;
  drafts: Map<string, StoredDraft & { userId: string }>;
}

/** Bản lưu trữ trong bộ nhớ, cùng hành vi với bản Postgres (dùng cho unit test). */
export function createMemoryStores(): Stores & { data: MemoryData } {
  const data: MemoryData = {
    requests: [],
    cache: new Map(),
    usage: new Map(),
    feedback: [],
    drafts: new Map(),
  };
  const usageKey = (userId: string, day: string) => `${userId}|${day}`;

  return {
    data,
    requestLog: {
      async insert(row) {
        if (data.requests.some((r) => r.id === row.id)) throw new Error('duplicate request id');
        data.requests.push({ ...row });
      },
      async isOwnedBy(requestId, userId) {
        return data.requests.some((r) => r.id === requestId && r.userId === userId);
      },
    },
    quota: {
      async reserve(userId, day, limit) {
        const key = usageKey(userId, day);
        const current = data.usage.get(key) ?? 0;
        if (limit <= 0 || current >= limit) return null;
        data.usage.set(key, current + 1);
        return current + 1;
      },
      async release(userId, day) {
        const key = usageKey(userId, day);
        data.usage.set(key, Math.max(0, (data.usage.get(key) ?? 0) - 1));
      },
      async current(userId, day) {
        return data.usage.get(usageKey(userId, day)) ?? 0;
      },
    },
    cache: {
      async hit(key, maxAgeDays) {
        const entry = data.cache.get(key);
        if (!entry) return null;
        if (Date.now() - entry.createdAt.getTime() > maxAgeDays * 86_400_000) return null;
        entry.hitCount += 1;
        return structuredClone(entry.result);
      },
      async set(entry) {
        data.cache.set(entry.key, {
          ...structuredClone(entry),
          hitCount: 0,
          createdAt: new Date(),
        });
      },
    },
    feedback: {
      async insert(row) {
        if (!data.requests.some((r) => r.id === row.requestId)) throw new Error('foreign key');
        data.feedback.push({ ...row });
      },
    },
    drafts: {
      async list(userId) {
        return [...data.drafts.values()]
          .filter((d) => d.userId === userId)
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      },
      async get(userId, id) {
        const draft = data.drafts.get(id);
        return draft && draft.userId === userId ? draft : null;
      },
      async count(userId) {
        return [...data.drafts.values()].filter((d) => d.userId === userId).length;
      },
      async create(userId, input) {
        const now = new Date();
        const draft = {
          id: randomUUID(),
          userId,
          title: input.title,
          cv: structuredClone(input.cv),
          createdAt: now,
          updatedAt: now,
        };
        data.drafts.set(draft.id, draft);
        return draft;
      },
      async update(userId, id, input) {
        const draft = data.drafts.get(id);
        if (!draft || draft.userId !== userId) return null;
        const next = {
          ...draft,
          title: input.title,
          cv: structuredClone(input.cv),
          updatedAt: new Date(),
        };
        data.drafts.set(id, next);
        return next;
      },
      async remove(userId, id) {
        const draft = data.drafts.get(id);
        if (!draft || draft.userId !== userId) return false;
        return data.drafts.delete(id);
      },
    },
  };
}
