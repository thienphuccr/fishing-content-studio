-- AlterTable
ALTER TABLE "ScriptScene" ADD COLUMN     "footageAssetId" TEXT;

-- CreateIndex
CREATE INDEX "ScriptScene_footageAssetId_idx" ON "ScriptScene"("footageAssetId");

-- AddForeignKey
ALTER TABLE "ScriptScene" ADD CONSTRAINT "ScriptScene_footageAssetId_fkey" FOREIGN KEY ("footageAssetId") REFERENCES "FootageAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
