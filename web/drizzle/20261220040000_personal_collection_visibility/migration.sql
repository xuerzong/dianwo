ALTER TABLE "app_collections" ALTER COLUMN "visibility" SET DEFAULT 'public';
--> statement-breakpoint
UPDATE "app_collections"
SET "visibility" = 'public'
WHERE EXISTS (
  SELECT 1 FROM "app_collections_to_users" membership
  WHERE membership."collection_id" = "app_collections"."id"
    AND membership."role" = 'owner'
);
