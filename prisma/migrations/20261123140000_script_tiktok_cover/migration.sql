-- AlterTable
ALTER TABLE "Script" ADD COLUMN     "tiktokCoverStoredName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tiktokCoverMimeType" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tiktokCoverWidth" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tiktokCoverHeight" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tiktokCoverSizeBytes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tiktokCoverUpdatedAt" TIMESTAMP(3);