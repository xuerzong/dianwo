ALTER TABLE "app_collections" ADD COLUMN "forked_from_collection_id" varchar;
--> statement-breakpoint
ALTER TABLE "app_collections" ADD CONSTRAINT "app_collections_forked_from_collection_id_fkey" FOREIGN KEY ("forked_from_collection_id") REFERENCES "app_collections"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "app_collections_forked_from_idx" ON "app_collections" ("forked_from_collection_id");
