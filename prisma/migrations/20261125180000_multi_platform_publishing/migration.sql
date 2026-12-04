-- ContentPost: caption/hashtags theo nền tảng (không đụng dữ liệu hiện có)
ALTER TABLE "ContentPost" ADD COLUMN "caption" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ContentPost" ADD COLUMN "hashtags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "ContentPost_userId_scriptId_platform_idx" ON "ContentPost"("userId", "scriptId", "platform");

-- Hồ sơ kênh Fish & Tree (thủ công, không OAuth)
CREATE TABLE "UserPublishingSettings" (
    "userId" TEXT NOT NULL,
    "brandName" TEXT NOT NULL DEFAULT 'Fish & Tree',
    "tiktokChannelUrl" TEXT NOT NULL DEFAULT '',
    "facebookPageUrl" TEXT NOT NULL DEFAULT '',
    "youtubeChannelUrl" TEXT NOT NULL DEFAULT '',
    "websiteUrl" TEXT NOT NULL DEFAULT '',
    "platformTiktokEnabled" BOOLEAN NOT NULL DEFAULT true,
    "platformFacebookEnabled" BOOLEAN NOT NULL DEFAULT true,
    "platformYoutubeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPublishingSettings_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "UserPublishingSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);