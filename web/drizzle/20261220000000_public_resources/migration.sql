CREATE TYPE "app_visibility" AS ENUM ('private', 'public');
--> statement-breakpoint
ALTER TABLE "app_collections" ADD COLUMN "visibility" "app_visibility" DEFAULT 'private' NOT NULL;
--> statement-breakpoint
CREATE INDEX "app_collections_visibility_updated_at_idx" ON "app_collections" ("visibility", "updated_at");
--> statement-breakpoint
ALTER TABLE "app_contents" ADD COLUMN "owner_id" varchar;
--> statement-breakpoint
UPDATE "app_contents" SET "owner_id" = "user_id";
--> statement-breakpoint
ALTER TABLE "app_contents" ADD COLUMN "visibility" "app_visibility" DEFAULT 'private' NOT NULL;
--> statement-breakpoint
CREATE TABLE "app_user_contents" (
	"user_id" varchar NOT NULL,
	"content_id" varchar NOT NULL,
	"practice_count" integer DEFAULT 0 NOT NULL,
	"last_practiced_at" timestamp with time zone,
	"best_accuracy" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_user_contents_user_id_content_id_pk" PRIMARY KEY("user_id", "content_id")
);
--> statement-breakpoint
INSERT INTO "app_user_contents" (
	"user_id",
	"content_id",
	"practice_count",
	"last_practiced_at",
	"best_accuracy",
	"created_at",
	"updated_at"
)
SELECT
	"owner_id",
	"id",
	"practice_count",
	"last_practiced_at",
	"best_accuracy",
	"created_at",
	"updated_at"
FROM "app_contents"
WHERE "owner_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX "app_user_contents_content_idx" ON "app_user_contents" ("content_id");
--> statement-breakpoint
CREATE INDEX "app_user_contents_user_created_at_idx" ON "app_user_contents" ("user_id", "created_at");
--> statement-breakpoint
ALTER TABLE "app_user_contents" ADD CONSTRAINT "app_user_contents_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "app_user_contents" ADD CONSTRAINT "app_user_contents_content_id_app_contents_id_fkey" FOREIGN KEY ("content_id") REFERENCES "app_contents"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "app_content_cards" ADD COLUMN "user_id" varchar;
--> statement-breakpoint
UPDATE "app_content_cards" card
SET "user_id" = content."owner_id"
FROM "app_contents" content
WHERE content."id" = card."content_id";
--> statement-breakpoint
DELETE FROM "app_content_cards" WHERE "user_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "app_content_cards" ALTER COLUMN "user_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "app_content_cards" DROP CONSTRAINT "app_content_cards_pkey";
--> statement-breakpoint
ALTER TABLE "app_content_cards" ADD CONSTRAINT "app_content_cards_pkey" PRIMARY KEY ("user_id", "content_id");
--> statement-breakpoint
ALTER TABLE "app_content_cards" ADD CONSTRAINT "app_content_cards_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX "app_content_cards_content_idx" ON "app_content_cards" ("content_id");
--> statement-breakpoint
CREATE INDEX "app_content_cards_user_due_idx" ON "app_content_cards" ("user_id", "due");
--> statement-breakpoint
DROP INDEX IF EXISTS "app_contents_user_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "app_contents_user_kind_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "app_contents_user_created_at_idx";
--> statement-breakpoint
ALTER TABLE "app_contents" DROP CONSTRAINT IF EXISTS "desktop_contents_user_id_users_id_fkey";
--> statement-breakpoint
ALTER TABLE "app_contents" DROP CONSTRAINT IF EXISTS "app_contents_user_id_users_id_fkey";
--> statement-breakpoint
ALTER TABLE "app_contents" DROP COLUMN "user_id";
--> statement-breakpoint
ALTER TABLE "app_contents" DROP COLUMN "practice_count";
--> statement-breakpoint
ALTER TABLE "app_contents" DROP COLUMN "last_practiced_at";
--> statement-breakpoint
ALTER TABLE "app_contents" DROP COLUMN "best_accuracy";
--> statement-breakpoint
ALTER TABLE "app_contents" ADD CONSTRAINT "app_contents_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX "app_contents_owner_idx" ON "app_contents" ("owner_id");
--> statement-breakpoint
CREATE INDEX "app_contents_owner_kind_idx" ON "app_contents" ("owner_id", "kind");
--> statement-breakpoint
CREATE INDEX "app_contents_owner_created_at_idx" ON "app_contents" ("owner_id", "created_at");
--> statement-breakpoint
CREATE INDEX "app_contents_visibility_kind_created_at_idx" ON "app_contents" ("visibility", "kind", "created_at");
