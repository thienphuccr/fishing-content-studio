-- AlterEnum
ALTER TYPE "ScriptStatus" ADD VALUE 'PUBLISHED';

-- AlterTable
ALTER TABLE "ContentPost" ADD COLUMN "postUrl" TEXT NOT NULL DEFAULT '';