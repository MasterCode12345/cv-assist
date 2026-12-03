CREATE TABLE "cv_ai_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"feature" text NOT NULL,
	"params" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"prompt_version" text NOT NULL,
	"hit_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cv_ai_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"accepted" boolean NOT NULL,
	"item" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cv_ai_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"feature" text NOT NULL,
	"provider" text,
	"model" text,
	"prompt_version" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"latency_ms" integer,
	"status" text NOT NULL,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cv_ai_requests_status_check" CHECK ("cv_ai_requests"."status" in ('success', 'cache_hit', 'error', 'rate_limited'))
);
--> statement-breakpoint
CREATE TABLE "cv_ai_usage_daily" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "cv_ai_usage_daily_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "cv_ai_usage_daily_count_check" CHECK ("cv_ai_usage_daily"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "cv_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"language" text NOT NULL,
	"template" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cv_ai_feedback" ADD CONSTRAINT "cv_ai_feedback_request_id_cv_ai_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."cv_ai_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cv_ai_cache_feature_created_idx" ON "cv_ai_cache" USING btree ("feature","created_at");--> statement-breakpoint
CREATE INDEX "cv_ai_feedback_request_idx" ON "cv_ai_feedback" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "cv_ai_requests_user_created_idx" ON "cv_ai_requests" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "cv_ai_requests_feature_created_idx" ON "cv_ai_requests" USING btree ("feature","created_at");--> statement-breakpoint
CREATE INDEX "cv_drafts_user_updated_idx" ON "cv_drafts" USING btree ("user_id","updated_at");