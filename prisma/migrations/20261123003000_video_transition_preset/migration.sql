-- CreateEnum
CREATE TYPE "VideoTransitionPreset" AS ENUM ('NONE', 'GENTLE', 'DYNAMIC', 'LIGHT_ROTATE', 'RANDOM');

-- AlterTable
ALTER TABLE "VideoJob" ADD COLUMN "transitionPreset" "VideoTransitionPreset" NOT NULL DEFAULT 'GENTLE';