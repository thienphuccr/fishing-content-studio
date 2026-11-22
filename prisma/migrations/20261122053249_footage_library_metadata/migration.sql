-- AlterTable
ALTER TABLE "FootageAsset" ADD COLUMN     "format" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sizeBytes" INTEGER NOT NULL DEFAULT 0;
