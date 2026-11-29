declare global {
  namespace Express {
    interface Locals {
      /** Id của request HTTP (header x-request-id). */
      requestId: string;
      /** Id người dùng phía bên gọi (header x-user-id), có sau middleware requireUserId. */
      userId?: string;
    }
  }
}

export {};
