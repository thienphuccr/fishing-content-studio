-- Phase 1 foundation.
-- Intended breaking change: drop prototype tables and demo rows.
-- Does not DROP DATABASE or reset the PostgreSQL instance.

DROP TABLE IF EXISTS "Production" CASCADE;
DROP TABLE IF EXISTS "CalendarItem" CASCADE;
DROP TABLE IF EXISTS "AnalyticsVideo" CASCADE;
DROP TABLE IF EXISTS "Settings" CASCADE;
DROP TABLE IF EXISTS "Script" CASCADE;
DROP TABLE IF EXISTS "Idea" CASCADE;
DROP TABLE IF EXISTS "Product" CASCADE;
DROP TABLE IF EXISTS "User" CASCADE;

CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MEMBER');
CREATE TYPE "IdeaCategory" AS ENUM ('FISHING_KNOWLEDGE', 'GEAR_REVIEW', 'FISH_SPECIES', 'FISHING_TIPS', 'PRODUCT_PROMOTION', 'ENTERTAINMENT');
CREATE TYPE "IdeaStatus" AS ENUM ('BACKLOG', 'SELECTED', 'IN_PRODUCTION', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "IdeaPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "IdeaSource" AS ENUM ('MANUAL', 'RESEARCH', 'DEMO');
CREATE TYPE "ScriptStatus" AS ENUM ('DRAFT', 'REVIEW', 'APPROVED', 'ARCHIVED');
CREATE TYPE "PostPlatform" AS ENUM ('TIKTOK', 'YOUTUBE_SHORTS', 'FACEBOOK_REELS');
CREATE TYPE "PostStatus" AS ENUM ('PLANNED', 'IN_PRODUCTION', 'READY_FOR_REVIEW', 'APPROVED', 'PUBLISHED', 'FAILED', 'CANCELLED');
CREATE TYPE "ProductStatus" AS ENUM ('RESEARCHING', 'ACTIVE', 'INACTIVE', 'ARCHIVED');
CREATE TYPE "ProductCategory" AS ENUM ('ROD', 'REEL', 'LINE', 'LURE', 'BAIT', 'ACCESSORY', 'OTHER');

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Idea" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" "IdeaCategory" NOT NULL,
    "targetAudience" TEXT NOT NULL DEFAULT '',
    "contentAngle" TEXT NOT NULL DEFAULT '',
    "priority" "IdeaPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "IdeaStatus" NOT NULL DEFAULT 'BACKLOG',
    "source" "IdeaSource" NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Idea_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Script" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ideaId" TEXT,
    "title" TEXT NOT NULL,
    "hook" TEXT NOT NULL DEFAULT '',
    "introduction" TEXT NOT NULL DEFAULT '',
    "mainContent" TEXT NOT NULL DEFAULT '',
    "conclusion" TEXT NOT NULL DEFAULT '',
    "caption" TEXT NOT NULL DEFAULT '',
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "estimatedDuration" INTEGER NOT NULL DEFAULT 0,
    "voiceStyle" TEXT NOT NULL DEFAULT '',
    "status" "ScriptStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Script_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ScriptScene" (
    "id" TEXT NOT NULL,
    "scriptId" TEXT NOT NULL,
    "sceneOrder" INTEGER NOT NULL,
    "duration" INTEGER NOT NULL DEFAULT 0,
    "narration" TEXT NOT NULL DEFAULT '',
    "visualDescription" TEXT NOT NULL DEFAULT '',
    "screenText" TEXT NOT NULL DEFAULT '',
    "transition" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ScriptScene_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContentPost" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scriptId" TEXT,
    "title" TEXT NOT NULL,
    "platform" "PostPlatform" NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "status" "PostStatus" NOT NULL DEFAULT 'PLANNED',
    "externalPostId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentPost_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL DEFAULT '',
    "category" "ProductCategory" NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "price" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "productUrl" TEXT NOT NULL DEFAULT '',
    "affiliateUrl" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT NOT NULL DEFAULT '',
    "status" "ProductStatus" NOT NULL DEFAULT 'RESEARCHING',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProductPost" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "contentPostId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductPost_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PostAnalytics" (
    "id" TEXT NOT NULL,
    "contentPostId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "revenue" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PostAnalytics_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "Idea_userId_idx" ON "Idea"("userId");
CREATE INDEX "Idea_userId_status_idx" ON "Idea"("userId", "status");
CREATE INDEX "Idea_userId_category_idx" ON "Idea"("userId", "category");
CREATE INDEX "Script_userId_idx" ON "Script"("userId");
CREATE INDEX "Script_userId_status_idx" ON "Script"("userId", "status");
CREATE INDEX "Script_ideaId_idx" ON "Script"("ideaId");
CREATE INDEX "ScriptScene_scriptId_idx" ON "ScriptScene"("scriptId");
CREATE UNIQUE INDEX "ScriptScene_scriptId_sceneOrder_key" ON "ScriptScene"("scriptId", "sceneOrder");
CREATE INDEX "ContentPost_userId_idx" ON "ContentPost"("userId");
CREATE INDEX "ContentPost_userId_status_idx" ON "ContentPost"("userId", "status");
CREATE INDEX "ContentPost_userId_platform_idx" ON "ContentPost"("userId", "platform");
CREATE INDEX "ContentPost_scheduledAt_idx" ON "ContentPost"("scheduledAt");
CREATE INDEX "ContentPost_scriptId_idx" ON "ContentPost"("scriptId");
CREATE INDEX "Product_userId_idx" ON "Product"("userId");
CREATE INDEX "Product_userId_status_idx" ON "Product"("userId", "status");
CREATE INDEX "Product_userId_category_idx" ON "Product"("userId", "category");
CREATE INDEX "ProductPost_contentPostId_idx" ON "ProductPost"("contentPostId");
CREATE UNIQUE INDEX "ProductPost_productId_contentPostId_key" ON "ProductPost"("productId", "contentPostId");
CREATE INDEX "PostAnalytics_contentPostId_recordedAt_idx" ON "PostAnalytics"("contentPostId", "recordedAt");

ALTER TABLE "Idea" ADD CONSTRAINT "Idea_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Script" ADD CONSTRAINT "Script_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Script" ADD CONSTRAINT "Script_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "Idea"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ScriptScene" ADD CONSTRAINT "ScriptScene_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentPost" ADD CONSTRAINT "ContentPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentPost" ADD CONSTRAINT "ContentPost_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductPost" ADD CONSTRAINT "ProductPost_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductPost" ADD CONSTRAINT "ProductPost_contentPostId_fkey" FOREIGN KEY ("contentPostId") REFERENCES "ContentPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostAnalytics" ADD CONSTRAINT "PostAnalytics_contentPostId_fkey" FOREIGN KEY ("contentPostId") REFERENCES "ContentPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
