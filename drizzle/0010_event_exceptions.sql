CREATE TABLE "event_exception" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"event_id" text NOT NULL,
	"occurrence_date" date NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"title" text,
	"description" text,
	"location" text,
	"start_date" date,
	"start_time" time,
	"end_date" date,
	"end_time" time,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "event_exception_fields" CHECK ("event_exception"."cancelled" or ("event_exception"."title" is not null and "event_exception"."start_date" is not null and "event_exception"."end_date" is not null)),
	CONSTRAINT "event_exception_times_together" CHECK (("event_exception"."start_time" is null) = ("event_exception"."end_time" is null)),
	CONSTRAINT "event_exception_end_after_start" CHECK ("event_exception"."cancelled" or "event_exception"."end_date" > "event_exception"."start_date" or ("event_exception"."end_date" = "event_exception"."start_date" and ("event_exception"."start_time" is null or "event_exception"."end_time" > "event_exception"."start_time")))
);
--> statement-breakpoint
ALTER TABLE "event_exception" ADD CONSTRAINT "event_exception_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_exception" ADD CONSTRAINT "event_exception_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "event_exception_event_date_key" ON "event_exception" USING btree ("event_id","occurrence_date") WHERE "event_exception"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "event_exception_user_dates_idx" ON "event_exception" USING btree ("user_id","start_date","end_date");