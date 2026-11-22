-- AlterEnum
ALTER TYPE "VideoJobStatus" ADD VALUE 'SYNTHESIZING';

-- AlterTable
ALTER TABLE "VideoJob" ADD COLUMN     "audioDurationMs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "narration" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "voiceName" TEXT NOT NULL DEFAULT 'vi-VN-HoaiMyNeural';
