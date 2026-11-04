CREATE TABLE "event" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"location" text,
	"start_date" date NOT NULL,
	"start_time" time,
	"end_date" date NOT NULL,
	"end_time" time,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "event_times_together" CHECK (("event"."start_time" is null) = ("event"."end_time" is null)),
	CONSTRAINT "event_end_after_start" CHECK ("event"."end_date" > "event"."start_date" or ("event"."end_date" = "event"."start_date" and ("event"."start_time" is null or "event"."end_time" > "event"."start_time")))
);
--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_user_id_idx" ON "event" USING btree ("user_id");