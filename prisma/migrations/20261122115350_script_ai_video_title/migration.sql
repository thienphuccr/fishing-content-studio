-- AlterTable
ALTER TABLE "Script" ADD COLUMN     "aiVideoTitle" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "VideoJob" ADD COLUMN     "videoTitle" TEXT NOT NULL DEFAULT '';
