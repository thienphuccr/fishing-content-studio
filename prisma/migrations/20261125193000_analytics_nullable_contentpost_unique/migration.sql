-- PostAnalytics: nullable metrics (giữ nguyên các giá trị 0 hiện có — không UPDATE)
ALTER TABLE "PostAnalytics" ALTER COLUMN "views" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "views" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "likes" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "likes" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "comments" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "comments" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "shares" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "shares" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "saves" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "saves" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "clicks" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "clicks" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "orders" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "orders" DROP DEFAULT;
ALTER TABLE "PostAnalytics" ALTER COLUMN "revenue" DROP NOT NULL;
ALTER TABLE "PostAnalytics" ALTER COLUMN "revenue" DROP DEFAULT;

-- ContentPost: một bản ghi / user + script + platform (scriptId NULL vẫn cho phép nhiều bài lịch độc lập)
CREATE UNIQUE INDEX "ContentPost_userId_scriptId_platform_key" ON "ContentPost" ("userId", "scriptId", "platform");