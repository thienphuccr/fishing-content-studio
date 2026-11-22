-- CreateEnum
CREATE TYPE "ScriptProductionMode" AS ENUM ('AI_GENERATED', 'FROM_FOOTAGE');

-- AlterTable
ALTER TABLE "Script" ADD COLUMN     "productionMode" "ScriptProductionMode" NOT NULL DEFAULT 'AI_GENERATED',
ADD COLUMN     "sourceFootageId" TEXT;

-- CreateIndex
CREATE INDEX "Script_sourceFootageId_idx" ON "Script"("sourceFootageId");

-- AddForeignKey
ALTER TABLE "Script" ADD CONSTRAINT "Script_sourceFootageId_fkey" FOREIGN KEY ("sourceFootageId") REFERENCES "FootageAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
