ALTER TABLE "event" ADD COLUMN "repeat" text;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "repeat_until" date;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_repeat_valid" CHECK ("event"."repeat" in ('daily', 'weekly', 'monthly', 'yearly'));--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_repeat_until_valid" CHECK ("event"."repeat_until" is null or ("event"."repeat" is not null and "event"."repeat_until" >= "event"."start_date"));