-- CreateTable
CREATE TABLE "ImageQaRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scriptId" TEXT NOT NULL,
    "assetKind" TEXT NOT NULL,
    "sceneId" TEXT,
    "imageAssetId" TEXT,
    "coverStoredName" TEXT NOT NULL DEFAULT '',
    "assetContentHash" TEXT NOT NULL,
    "lockVersion" INTEGER NOT NULL,
    "snapshotHash" TEXT NOT NULL,
    "qaPolicyVersion" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "userApproval" TEXT NOT NULL DEFAULT 'PENDING',
    "overrideReason" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL DEFAULT '',
    "findings" JSONB NOT NULL DEFAULT '[]',
    "unverifiableChecks" JSONB NOT NULL DEFAULT '[]',
    "checkedAt" TIMESTAMP(3),
    "errorMessage" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImageQaRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ImageQaRun_userId_scriptId_idx" ON "ImageQaRun"("userId", "scriptId");
CREATE INDEX "ImageQaRun_scriptId_assetKind_sceneId_idx" ON "ImageQaRun"("scriptId", "assetKind", "sceneId");
CREATE INDEX "ImageQaRun_scriptId_imageAssetId_idx" ON "ImageQaRun"("scriptId", "imageAssetId");
CREATE INDEX "ImageQaRun_scriptId_assetContentHash_snapshotHash_qaPolicyVersio_idx" ON "ImageQaRun"("scriptId", "assetContentHash", "snapshotHash", "qaPolicyVersion");

ALTER TABLE "ImageQaRun" ADD CONSTRAINT "ImageQaRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ImageQaRun" ADD CONSTRAINT "ImageQaRun_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script"("id") ON DELETE CASCADE ON UPDATE CASCADE;