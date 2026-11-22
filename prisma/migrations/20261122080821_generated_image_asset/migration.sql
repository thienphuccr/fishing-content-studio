-- AlterTable
ALTER TABLE "ScriptScene" ADD COLUMN     "generatedImageAssetId" TEXT;

-- CreateTable
CREATE TABLE "GeneratedImageAsset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scriptId" TEXT,
    "prompt" TEXT NOT NULL DEFAULT '',
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/png',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'fake',
    "variant" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeneratedImageAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GeneratedImageAsset_userId_idx" ON "GeneratedImageAsset"("userId");

-- CreateIndex
CREATE INDEX "GeneratedImageAsset_userId_createdAt_idx" ON "GeneratedImageAsset"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "GeneratedImageAsset_scriptId_idx" ON "GeneratedImageAsset"("scriptId");

-- CreateIndex
CREATE INDEX "ScriptScene_generatedImageAssetId_idx" ON "ScriptScene"("generatedImageAssetId");

-- AddForeignKey
ALTER TABLE "ScriptScene" ADD CONSTRAINT "ScriptScene_generatedImageAssetId_fkey" FOREIGN KEY ("generatedImageAssetId") REFERENCES "GeneratedImageAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedImageAsset" ADD CONSTRAINT "GeneratedImageAsset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
