ALTER TABLE "task" ADD COLUMN "repeat" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "repeat_until" date;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_repeat_valid" CHECK ("task"."repeat" in ('daily', 'weekly', 'monthly', 'yearly'));--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_repeat_requires_date" CHECK ("task"."repeat" is null or "task"."due_date" is not null);--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_repeat_until_valid" CHECK ("task"."repeat_until" is null or ("task"."repeat" is not null and "task"."repeat_until" >= "task"."due_date"));