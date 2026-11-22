-- CreateEnum
CREATE TYPE "VideoJobRenderKind" AS ENUM ('SINGLE_FOOTAGE', 'SCRIPT_IMAGES');

-- AlterTable
ALTER TABLE "VideoJob" ADD COLUMN     "renderKind" "VideoJobRenderKind" NOT NULL DEFAULT 'SINGLE_FOOTAGE',
ADD COLUMN     "scriptId" TEXT,
ALTER COLUMN "footageAssetId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "VideoJob_scriptId_idx" ON "VideoJob"("scriptId");

-- CreateIndex
CREATE INDEX "VideoJob_userId_scriptId_status_idx" ON "VideoJob"("userId", "scriptId", "status");

-- AddForeignKey
ALTER TABLE "VideoJob" ADD CONSTRAINT "VideoJob_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script"("id") ON DELETE SET NULL ON UPDATE CASCADE;
