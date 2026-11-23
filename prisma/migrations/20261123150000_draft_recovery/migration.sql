-- CreateEnum
CREATE TYPE "DraftRecoveryStatus" AS ENUM ('PENDING', 'RECOVERED', 'DISCARDED');

-- CreateTable
CREATE TABLE "DraftRecovery" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ideaId" TEXT,
    "status" "DraftRecoveryStatus" NOT NULL DEFAULT 'PENDING',
    "topic" TEXT NOT NULL,
    "pillar" TEXT,
    "category" TEXT,
    "durationMode" TEXT NOT NULL,
    "planJson" JSONB NOT NULL,
    "pipelineVersion" INTEGER NOT NULL DEFAULT 1,
    "rawGeminiText" TEXT,
    "workingJson" JSONB,
    "failureStage" TEXT NOT NULL,
    "failureErrorCode" TEXT NOT NULL,
    "failureMessage" TEXT NOT NULL,
    "targetScriptId" TEXT,
    "targetScriptUpdatedAt" TIMESTAMP(3),
    "appliedScriptId" TEXT,
    "recoveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DraftRecovery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DraftRecovery_userId_idx" ON "DraftRecovery"("userId");

-- CreateIndex
CREATE INDEX "DraftRecovery_userId_status_idx" ON "DraftRecovery"("userId", "status");

-- CreateIndex
CREATE INDEX "DraftRecovery_ideaId_idx" ON "DraftRecovery"("ideaId");

-- AddForeignKey
ALTER TABLE "DraftRecovery" ADD CONSTRAINT "DraftRecovery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftRecovery" ADD CONSTRAINT "DraftRecovery_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "Idea"("id") ON DELETE SET NULL ON UPDATE CASCADE;