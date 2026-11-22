-- AlterTable: sceneId on GeneratedImageAsset (nullable, safe for existing rows)
ALTER TABLE "GeneratedImageAsset" ADD COLUMN "sceneId" TEXT;

-- Backfill only when exactly one scene references the image
UPDATE "GeneratedImageAsset" AS g
SET "sceneId" = sub."sceneId"
FROM (
  SELECT "generatedImageAssetId" AS image_id, MIN("id") AS "sceneId"
  FROM "ScriptScene"
  WHERE "generatedImageAssetId" IS NOT NULL
  GROUP BY "generatedImageAssetId"
  HAVING COUNT(*) = 1
) AS sub
WHERE g."id" = sub.image_id;

-- Additional backfill: image still has null sceneId but is the sole selected image for a scene with no competing legacy rows
UPDATE "GeneratedImageAsset" AS g
SET "sceneId" = s."id"
FROM "ScriptScene" AS s
WHERE g."sceneId" IS NULL
  AND s."generatedImageAssetId" = g."id"
  AND NOT EXISTS (
    SELECT 1 FROM "ScriptScene" AS other
    WHERE other."generatedImageAssetId" = g."id" AND other."id" <> s."id"
  );

-- CreateIndex
CREATE INDEX "GeneratedImageAsset_sceneId_idx" ON "GeneratedImageAsset"("sceneId");
CREATE INDEX "GeneratedImageAsset_userId_sceneId_idx" ON "GeneratedImageAsset"("userId", "sceneId");

-- AddForeignKey
ALTER TABLE "GeneratedImageAsset" ADD CONSTRAINT "GeneratedImageAsset_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "ScriptScene"("id") ON DELETE SET NULL ON UPDATE CASCADE;