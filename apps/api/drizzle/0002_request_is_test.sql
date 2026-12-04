ALTER TABLE "cv_ai_requests" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Đánh dấu dữ liệu thử nghiệm đã có: provider mock, model mock-*, x-user-id smoke-/eval-/e2e-.
-- Dòng cũ của provider mock mà chưa có provider/model (hết lượt, lỗi validate) không nhận ra được.
UPDATE "cv_ai_requests" SET "is_test" = true
WHERE "provider" = 'mock' OR "model" LIKE 'mock-%'
   OR "user_id" LIKE 'smoke-%' OR "user_id" LIKE 'eval-%' OR "user_id" LIKE 'e2e-%';
