import { Injectable } from '@nestjs/common'
import { PostPlatform } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'

export type PublishingSettingsDto = {
  brandName: string
  tiktokChannelUrl: string
  facebookPageUrl: string
  youtubeChannelUrl: string
  websiteUrl: string
  platformTiktokEnabled: boolean
  platformFacebookEnabled: boolean
  platformYoutubeEnabled: boolean
}

const defaults = (): PublishingSettingsDto => ({
  brandName: 'Fish & Tree',
  tiktokChannelUrl: '',
  facebookPageUrl: '',
  youtubeChannelUrl: '',
  websiteUrl: '',
  platformTiktokEnabled: true,
  platformFacebookEnabled: true,
  platformYoutubeEnabled: false,
})

@Injectable()
export class PublishingSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<PublishingSettingsDto> {
    const row = await this.prisma.userPublishingSettings.findUnique({ where: { userId } })
    if (!row) return defaults()
    return {
      brandName: row.brandName,
      tiktokChannelUrl: row.tiktokChannelUrl,
      facebookPageUrl: row.facebookPageUrl,
      youtubeChannelUrl: row.youtubeChannelUrl,
      websiteUrl: row.websiteUrl,
      platformTiktokEnabled: row.platformTiktokEnabled,
      platformFacebookEnabled: row.platformFacebookEnabled,
      platformYoutubeEnabled: row.platformYoutubeEnabled,
    }
  }

  async update(userId: string, patch: Partial<PublishingSettingsDto>): Promise<PublishingSettingsDto> {
    const base = await this.get(userId)
    const merged = { ...base, ...patch }
    await this.prisma.userPublishingSettings.upsert({
      where: { userId },
      create: { userId, ...merged },
      update: merged,
    })
    return merged
  }

  async enabledPlatforms(userId: string): Promise<PostPlatform[]> {
    const s = await this.get(userId)
    const out: PostPlatform[] = []
    if (s.platformTiktokEnabled) out.push(PostPlatform.TIKTOK)
    if (s.platformFacebookEnabled) out.push(PostPlatform.FACEBOOK_REELS)
    if (s.platformYoutubeEnabled) out.push(PostPlatform.YOUTUBE_SHORTS)
    return out
  }
}