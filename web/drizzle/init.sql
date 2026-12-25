DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_visibility') THEN
		CREATE TYPE "app_visibility" AS ENUM ('private', 'public');
	END IF;
END $$;
--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "app_sync_revision_seq";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "users" (
	"id" varchar PRIMARY KEY NOT NULL,
	"union_id" varchar,
	"name" varchar NOT NULL,
	"phone_number" varchar,
	"email" varchar NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"phone_number_verified" boolean DEFAULT false NOT NULL,
	"access_token" varchar,
	"invite_code" varchar NOT NULL,
	"inviter_id" varchar,
	"pro_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_inviter_id_users_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "users"("id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_union_id_uidx" ON "users" ("union_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_uidx" ON "users" ("phone_number");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_uidx" ON "users" ("email");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_access_token_uidx" ON "users" ("access_token");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "session" (
	"id" varchar PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" varchar NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_uidx" ON "session" ("token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "session" ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "account" (
	"id" varchar PRIMARY KEY NOT NULL,
	"account_id" varchar NOT NULL,
	"provider_id" varchar NOT NULL,
	"user_id" varchar NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "accounts_user_idx" ON "account" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "accounts_provider_account_uidx" ON "account" ("provider_id", "account_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "verification" (
	"id" varchar PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "verifications_identifier_idx" ON "verification" ("identifier");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "verifications_expires_at_idx" ON "verification" ("expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_access_tokens" (
	"id" varchar PRIMARY KEY NOT NULL,
	"user_id" varchar NOT NULL,
	"name" varchar(100) DEFAULT 'Access Token' NOT NULL,
	"token" varchar NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "user_access_tokens_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_access_tokens_user_idx" ON "user_access_tokens" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_access_tokens_token_uidx" ON "user_access_tokens" ("token");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_collections" (
	"id" varchar PRIMARY KEY NOT NULL,
	"uid" varchar(64) DEFAULT gen_random_uuid()::text NOT NULL,
	"name" varchar(100) NOT NULL,
	"color" varchar(32) DEFAULT '#3d8bff' NOT NULL,
	"visibility" "app_visibility" DEFAULT 'public' NOT NULL,
	"share_id" varchar(16),
	"fork_mode" varchar(16) DEFAULT 'copy' NOT NULL,
	"forked_from_collection_id" varchar,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sync_revision" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "app_collections_forked_from_collection_id_fkey" FOREIGN KEY ("forked_from_collection_id") REFERENCES "app_collections"("id") ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE "app_collections" ADD COLUMN IF NOT EXISTS "share_id" varchar(16);
--> statement-breakpoint
ALTER TABLE "app_collections" ALTER COLUMN "share_id" TYPE varchar(16);
--> statement-breakpoint
ALTER TABLE "app_collections" ADD COLUMN IF NOT EXISTS "fork_mode" varchar(16) DEFAULT 'copy' NOT NULL;
--> statement-breakpoint
ALTER TABLE "app_collections" ADD COLUMN IF NOT EXISTS "uid" varchar(64);
--> statement-breakpoint
UPDATE "app_collections" SET "uid" = gen_random_uuid()::text WHERE "uid" IS NULL OR "uid" = '';
--> statement-breakpoint
ALTER TABLE "app_collections" ALTER COLUMN "uid" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "app_collections" ALTER COLUMN "uid" SET DEFAULT gen_random_uuid()::text;
--> statement-breakpoint
ALTER TABLE "app_collections" ADD COLUMN IF NOT EXISTS "sync_revision" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "app_collections" SET "sync_revision" = nextval('app_sync_revision_seq') WHERE "sync_revision" = 0;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_name_idx" ON "app_collections" ((lower("name")));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_visibility_updated_at_idx" ON "app_collections" ("visibility", "updated_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_collections_share_id_uidx" ON "app_collections" ("share_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_forked_from_idx" ON "app_collections" ("forked_from_collection_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_fork_mode_idx" ON "app_collections" ("fork_mode");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_collections_uid_uidx" ON "app_collections" ("uid");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_collections_to_users" (
	"collection_id" varchar NOT NULL,
	"user_id" varchar NOT NULL,
	"role" varchar(16) DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_collections_to_users_collection_id_user_id_pk" PRIMARY KEY("collection_id", "user_id"),
	CONSTRAINT "app_collections_to_users_collection_id_app_collections_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "app_collections"("id") ON DELETE cascade,
	CONSTRAINT "app_collections_to_users_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_to_users_user_idx" ON "app_collections_to_users" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_to_users_collection_idx" ON "app_collections_to_users" ("collection_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_contents" (
	"id" varchar PRIMARY KEY NOT NULL,
	"uid" varchar(64) DEFAULT gen_random_uuid()::text NOT NULL,
	"owner_id" varchar,
	"visibility" "app_visibility" DEFAULT 'private' NOT NULL,
	"kind" varchar(16) NOT NULL,
	"text" text NOT NULL,
	"lemma" varchar(200),
	"text_hash" varchar(32) NOT NULL,
	"translation" text,
	"meta" jsonb DEFAULT '{"language":null,"phonetic":null,"upos":null,"senses":[],"generated_at":null,"inflections":[],"collocations":[],"examples":[],"chunks":[],"units":[]}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sync_revision" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "app_contents_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE "app_contents" ADD COLUMN IF NOT EXISTS "uid" varchar(64);
--> statement-breakpoint
UPDATE "app_contents" SET "uid" = gen_random_uuid()::text WHERE "uid" IS NULL OR "uid" = '';
--> statement-breakpoint
ALTER TABLE "app_contents" ALTER COLUMN "uid" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "app_contents" ALTER COLUMN "uid" SET DEFAULT gen_random_uuid()::text;
--> statement-breakpoint
ALTER TABLE "app_contents" ADD COLUMN IF NOT EXISTS "sync_revision" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "app_contents" SET "sync_revision" = nextval('app_sync_revision_seq') WHERE "sync_revision" = 0;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_contents_uid_uidx" ON "app_contents" ("uid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_contents_owner_idx" ON "app_contents" ("owner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_contents_owner_kind_idx" ON "app_contents" ("owner_id", "kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_contents_text_hash_idx" ON "app_contents" ("text_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_contents_owner_created_at_idx" ON "app_contents" ("owner_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_contents_visibility_kind_created_at_idx" ON "app_contents" ("visibility", "kind", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_user_contents" (
	"user_id" varchar NOT NULL,
	"content_id" varchar NOT NULL,
	"practice_count" integer DEFAULT 0 NOT NULL,
	"last_practiced_at" timestamp with time zone,
	"best_accuracy" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sync_revision" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "app_user_contents_user_id_content_id_pk" PRIMARY KEY("user_id", "content_id"),
	CONSTRAINT "app_user_contents_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade,
	CONSTRAINT "app_user_contents_content_id_app_contents_id_fkey" FOREIGN KEY ("content_id") REFERENCES "app_contents"("id") ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE "app_user_contents" ADD COLUMN IF NOT EXISTS "sync_revision" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_user_contents_content_idx" ON "app_user_contents" ("content_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_user_contents_user_created_at_idx" ON "app_user_contents" ("user_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_collection_contents" (
	"collection_id" varchar NOT NULL,
	"content_id" varchar NOT NULL,
	"text_hash" varchar(32) DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_collection_contents_collection_id_content_id_pk" PRIMARY KEY("collection_id", "content_id"),
	CONSTRAINT "app_collection_contents_collection_id_app_collections_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "app_collections"("id") ON DELETE cascade,
	CONSTRAINT "app_collection_contents_content_id_app_contents_id_fkey" FOREIGN KEY ("content_id") REFERENCES "app_contents"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collection_contents_content_idx" ON "app_collection_contents" ("content_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collection_contents_text_hash_idx" ON "app_collection_contents" ("text_hash");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_collection_content_overrides" (
	"collection_id" varchar NOT NULL,
	"source_content_id" varchar NOT NULL,
	"content_id" varchar,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_collection_content_overrides_collection_id_source_content_id_pk" PRIMARY KEY("collection_id", "source_content_id"),
	CONSTRAINT "app_collection_content_overrides_collection_id_app_collections_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "app_collections"("id") ON DELETE cascade,
	CONSTRAINT "app_collection_content_overrides_source_content_id_app_contents_id_fkey" FOREIGN KEY ("source_content_id") REFERENCES "app_contents"("id") ON DELETE cascade,
	CONSTRAINT "app_collection_content_overrides_content_id_app_contents_id_fkey" FOREIGN KEY ("content_id") REFERENCES "app_contents"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collection_content_overrides_content_idx" ON "app_collection_content_overrides" ("content_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collection_content_overrides_source_idx" ON "app_collection_content_overrides" ("source_content_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_content_cards" (
	"user_id" varchar NOT NULL,
	"content_id" varchar NOT NULL,
	"card_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"due" timestamp with time zone NOT NULL,
	"state" smallint NOT NULL,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"last_review" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_content_cards_user_id_content_id_pk" PRIMARY KEY("user_id", "content_id"),
	CONSTRAINT "app_content_cards_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade,
	CONSTRAINT "app_content_cards_content_id_app_contents_id_fkey" FOREIGN KEY ("content_id") REFERENCES "app_contents"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_content_cards_content_idx" ON "app_content_cards" ("content_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_content_cards_due_idx" ON "app_content_cards" ("due");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_content_cards_user_due_idx" ON "app_content_cards" ("user_id", "due");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_content_reviews" (
	"id" varchar PRIMARY KEY NOT NULL,
	"uid" varchar(64) DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" varchar NOT NULL,
	"content_id" varchar NOT NULL,
	"rating" integer NOT NULL,
	"review_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reviewed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sync_revision" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "app_content_reviews_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade,
	CONSTRAINT "app_content_reviews_content_id_app_contents_id_fkey" FOREIGN KEY ("content_id") REFERENCES "app_contents"("id") ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE "app_content_reviews" ADD COLUMN IF NOT EXISTS "uid" varchar(64);
--> statement-breakpoint
ALTER TABLE "app_content_reviews" ADD COLUMN IF NOT EXISTS "sync_revision" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "app_content_reviews" SET "uid" = gen_random_uuid()::text WHERE "uid" IS NULL OR "uid" = '';
--> statement-breakpoint
ALTER TABLE "app_content_reviews" ALTER COLUMN "uid" SET DEFAULT gen_random_uuid()::text;
--> statement-breakpoint
ALTER TABLE "app_content_reviews" ALTER COLUMN "uid" SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_content_reviews_uid_uidx" ON "app_content_reviews" ("uid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_content_reviews_content_reviewed_idx" ON "app_content_reviews" ("content_id", "reviewed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_content_reviews_user_reviewed_idx" ON "app_content_reviews" ("user_id", "reviewed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_sync_tombstones" (
	"user_id" varchar NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"entity_type" varchar(16) NOT NULL,
	"entity_id" varchar(64) NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sync_revision" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "app_sync_tombstones_user_id_entity_type_entity_id_pk" PRIMARY KEY("user_id","entity_type","entity_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_sync_tombstones_user_revision_idx" ON "app_sync_tombstones" ("user_id", "sync_revision");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app_bump_sync_revision"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	NEW."sync_revision" := nextval('app_sync_revision_seq');
	RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "app_collections_bump_sync_revision" ON "app_collections";
--> statement-breakpoint
CREATE TRIGGER "app_collections_bump_sync_revision" BEFORE INSERT OR UPDATE ON "app_collections" FOR EACH ROW EXECUTE FUNCTION "app_bump_sync_revision"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "app_contents_bump_sync_revision" ON "app_contents";
--> statement-breakpoint
CREATE TRIGGER "app_contents_bump_sync_revision" BEFORE INSERT OR UPDATE ON "app_contents" FOR EACH ROW EXECUTE FUNCTION "app_bump_sync_revision"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "app_sync_tombstones_bump_sync_revision" ON "app_sync_tombstones";
--> statement-breakpoint
CREATE TRIGGER "app_sync_tombstones_bump_sync_revision" BEFORE INSERT OR UPDATE ON "app_sync_tombstones" FOR EACH ROW EXECUTE FUNCTION "app_bump_sync_revision"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "app_user_contents_bump_sync_revision" ON "app_user_contents";
--> statement-breakpoint
CREATE TRIGGER "app_user_contents_bump_sync_revision" BEFORE INSERT OR UPDATE ON "app_user_contents" FOR EACH ROW EXECUTE FUNCTION "app_bump_sync_revision"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "app_content_reviews_bump_sync_revision" ON "app_content_reviews";
--> statement-breakpoint
CREATE TRIGGER "app_content_reviews_bump_sync_revision" BEFORE INSERT OR UPDATE ON "app_content_reviews" FOR EACH ROW EXECUTE FUNCTION "app_bump_sync_revision"();
--> statement-breakpoint
UPDATE "app_user_contents" SET "sync_revision" = "sync_revision";
--> statement-breakpoint
UPDATE "app_content_reviews" SET "sync_revision" = "sync_revision";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_collection_publications" (
	"collection_id" varchar PRIMARY KEY NOT NULL REFERENCES "app_collections"("id") ON DELETE cascade,
	"revision" bigint DEFAULT 0 NOT NULL,
	"dpkg_key" varchar(512) DEFAULT '' NOT NULL,
	"manifest_key" varchar(512) DEFAULT '' NOT NULL,
	"upload_target" varchar(512) DEFAULT '' NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
