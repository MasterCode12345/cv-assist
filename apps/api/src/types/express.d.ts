import type { AiRequestState } from '../features/ai-request.js';

declare global {
  namespace Express {
    interface Locals {
      /** Id của request HTTP (header x-request-id). */
      requestId: string;
      /** Id người dùng phía bên gọi (header x-user-id), có sau middleware requireUserId. */
      userId?: string;
      /** Trạng thái của request AI hiện tại (để ghi đúng một dòng cv_ai_requests). */
      aiRequest?: AiRequestState;
    }
  }
}

export {};
