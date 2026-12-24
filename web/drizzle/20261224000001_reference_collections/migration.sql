ALTER TABLE "app_collections" ADD COLUMN IF NOT EXISTS "fork_mode" varchar(16) DEFAULT 'copy' NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_collections_fork_mode_idx" ON "app_collections" ("fork_mode");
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
