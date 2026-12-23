ALTER TABLE "app_collections" ADD COLUMN "share_id" varchar(8);
--> statement-breakpoint
CREATE UNIQUE INDEX "app_collections_share_id_uidx" ON "app_collections" ("share_id");
