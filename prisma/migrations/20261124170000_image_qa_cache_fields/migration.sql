ALTER TABLE "ImageQaRun" ADD COLUMN IF NOT EXISTS "contractFingerprint" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ImageQaRun" ADD COLUMN IF NOT EXISTS "referencePackHash" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ImageQaRun" ADD COLUMN IF NOT EXISTS "promptTokens" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ImageQaRun" ADD COLUMN IF NOT EXISTS "completionTokens" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "ImageQaFeedback" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scriptId" TEXT NOT NULL,
    "sourceRunId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "ruleHint" TEXT NOT NULL DEFAULT '',
    "sceneOrder" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ImageQaFeedback_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ImageQaFeedback_userId_scriptId_idx" ON "ImageQaFeedback"("userId", "scriptId");
CREATE INDEX IF NOT EXISTS "ImageQaFeedback_scriptId_kind_idx" ON "ImageQaFeedback"("scriptId", "kind");

DO $$ BEGIN
  ALTER TABLE "ImageQaFeedback" ADD CONSTRAINT "ImageQaFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ImageQaFeedback" ADD CONSTRAINT "ImageQaFeedback_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;