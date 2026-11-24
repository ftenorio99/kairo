ALTER TABLE "task" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Preenche a posição das abertas e não excluídas na ordem de antes (SPEC-125, CA1): por hora, sem hora antes, e pela criação, dentro de cada usuário e vencimento.
UPDATE "task" SET "position" = "ranked"."position" FROM (SELECT "id", row_number() OVER (PARTITION BY "user_id", "due_date" ORDER BY "due_time" ASC NULLS FIRST, "created_at" ASC) - 1 AS "position" FROM "task" WHERE "deleted_at" IS NULL AND "completed_at" IS NULL) AS "ranked" WHERE "task"."id" = "ranked"."id";
