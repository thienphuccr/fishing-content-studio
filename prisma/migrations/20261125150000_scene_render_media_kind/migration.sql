-- CreateEnum
CREATE TYPE "SceneRenderMediaKind" AS ENUM ('IMAGE', 'VIDEO');

-- AlterTable
ALTER TABLE "ScriptScene" ADD COLUMN "renderMediaKind" "SceneRenderMediaKind" NOT NULL DEFAULT 'IMAGE';