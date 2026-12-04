import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { isPrismaUniqueViolation } from '../../common/prisma-errors'
import { PostPlatform, PostStatus, Prisma } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'
import { PublishingSettingsService } from './publishing-settings.service'
import {
  assertSingleScriptPlatformPost,
  findScriptPlatformPosts,
  normalizePublishPostUrl,
  parsePublishedAt,
} from '../scripts/script-publish'
import type { UpdateScriptPlatformPostDto } from './dto/update-script-platform-post.dto'

@Injectable()
export class ScriptPublishingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: PublishingSettingsService,
  ) {}

  async listForScript(userId: string, scriptId: string) {
    const script = await this.prisma.script.findFirst({ where: { id: scriptId, userId } })
    if (!script) throw new NotFoundException('Không tìm thấy kịch bản.')

    const platforms = await this.settings.enabledPlatforms(userId)
    const posts = await this.prisma.contentPost.findMany({
      where: { userId, scriptId },
      orderBy: { updatedAt: 'desc' },
    })
    const byPlatform = new Map<PostPlatform, (typeof posts)[number]>()
    for (const post of posts) {
      if (!byPlatform.has(post.platform)) byPlatform.set(post.platform, post)
    }

    return {
      scriptId,
      scriptTitle: script.title,
      scriptCaption: script.caption,
      scriptHashtags: script.hashtags,
      platforms: platforms.map((platform) => {
        const key = platform as PostPlatform
        const row = byPlatform.get(key)
        return {
          platform: key,
          post: row
            ? this.serializePost(row)
            : this.emptyShell(key, script.title, script.caption, script.hashtags),
        }
      }),
    }
  }

  async upsertPlatformPost(
    userId: string,
    scriptId: string,
    platform: PostPlatform,
    dto: UpdateScriptPlatformPostDto,
  ) {
    const script = await this.prisma.script.findFirst({ where: { id: scriptId, userId } })
    if (!script) throw new NotFoundException('Không tìm thấy kịch bản.')
    const enabled = await this.settings.enabledPlatforms(userId)
    if (!enabled.includes(platform as (typeof enabled)[number])) {
      throw new BadRequestException('Nền tảng này đang tắt trong Cài đặt.')
    }

    const matches = await findScriptPlatformPosts(this.prisma, userId, scriptId, platform)
    const existing = assertSingleScriptPlatformPost(matches, platform, scriptId)

    const title = (dto.title ?? existing?.title ?? script.title).trim()
    const caption = dto.caption ?? existing?.caption ?? ''
    const hashtags = dto.hashtags ?? existing?.hashtags ?? []
    const postUrl = dto.postUrl !== undefined ? normalizePublishPostUrl(dto.postUrl) : (existing?.postUrl ?? '')
    const data: Prisma.ContentPostUpdateInput = {
      title,
      caption,
      hashtags,
      ...(dto.status != null ? { status: dto.status } : {}),
      ...(dto.scheduledAt !== undefined
        ? { scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null }
        : {}),
      ...(dto.publishedAt !== undefined
        ? { publishedAt: dto.publishedAt ? parsePublishedAt(dto.publishedAt) : null }
        : {}),
      ...(dto.postUrl !== undefined ? { postUrl } : {}),
      ...(dto.externalPostId !== undefined ? { externalPostId: dto.externalPostId } : {}),
      ...(dto.notes != null ? { notes: dto.notes } : {}),
    }

    if (existing) {
      const updated = await this.prisma.contentPost.update({ where: { id: existing.id }, data })
      return this.serializePost(updated)
    }

    const createData = {
      userId,
      scriptId,
      platform,
      title,
      caption: caption || script.caption,
      hashtags: hashtags.length ? hashtags : script.hashtags,
      status: dto.status ?? PostStatus.PLANNED,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
      publishedAt: dto.publishedAt ? parsePublishedAt(dto.publishedAt) : null,
      postUrl,
      externalPostId: dto.externalPostId ?? null,
      notes: dto.notes ?? '',
    }
    try {
      const created = await this.prisma.contentPost.create({ data: createData })
      return this.serializePost(created)
    } catch (error) {
      if (!isPrismaUniqueViolation(error)) throw error
      const raced = assertSingleScriptPlatformPost(
        await findScriptPlatformPosts(this.prisma, userId, scriptId, platform),
        platform,
        scriptId,
      )
      if (!raced) {
        throw new ConflictException('Trùng bài đăng nền tảng — thử lại sau khi tải lại trang.')
      }
      const updated = await this.prisma.contentPost.update({ where: { id: raced.id }, data })
      return this.serializePost(updated)
    }
  }

  async copyFromPlatform(
    userId: string,
    scriptId: string,
    target: PostPlatform,
    source: PostPlatform,
  ) {
    const script = await this.prisma.script.findFirst({ where: { id: scriptId, userId } })
    if (!script) throw new NotFoundException('Không tìm thấy kịch bản.')
    const sourcePost = await this.resolvePlatformPost(userId, scriptId, source, script)
    return this.upsertPlatformPost(userId, scriptId, target, {
      title: sourcePost.title,
      caption: sourcePost.caption,
      hashtags: sourcePost.hashtags,
    })
  }

  async initFromScript(userId: string, scriptId: string, platform: PostPlatform) {
    const script = await this.prisma.script.findFirst({ where: { id: scriptId, userId } })
    if (!script) throw new NotFoundException('Không tìm thấy kịch bản.')
    const matches = await findScriptPlatformPosts(this.prisma, userId, scriptId, platform)
    const existing = assertSingleScriptPlatformPost(matches, platform, scriptId)
    if (existing) return this.serializePost(existing)
    return this.upsertPlatformPost(userId, scriptId, platform, {
      title: script.title,
      caption: script.caption,
      hashtags: script.hashtags,
      status: PostStatus.PLANNED,
    })
  }

  private async resolvePlatformPost(
    userId: string,
    scriptId: string,
    platform: PostPlatform,
    script: { title: string; caption: string; hashtags: string[] },
  ) {
    const matches = await findScriptPlatformPosts(this.prisma, userId, scriptId, platform)
    const row = assertSingleScriptPlatformPost(matches, platform, scriptId)
    if (row) return row
    if (platform === 'TIKTOK') {
      return {
        title: script.title,
        caption: script.caption,
        hashtags: script.hashtags,
      } as { title: string; caption: string; hashtags: string[] }
    }
    return { title: script.title, caption: script.caption, hashtags: script.hashtags }
  }

  private emptyShell(
    platform: PostPlatform,
    title: string,
    caption: string,
    hashtags: string[],
  ) {
    return {
      id: null,
      platform,
      title,
      caption,
      hashtags,
      status: PostStatus.PLANNED,
      scheduledAt: null,
      publishedAt: null,
      postUrl: '',
      externalPostId: null,
      notes: '',
    }
  }

  private serializePost(row: {
    id: string
    platform: PostPlatform
    title: string
    caption?: string
    hashtags?: string[]
    status: PostStatus
    scheduledAt: Date | null
    publishedAt: Date | null
    postUrl: string
    externalPostId: string | null
    notes: string
  }) {
    return {
      id: row.id,
      platform: row.platform,
      title: row.title,
      caption: row.caption ?? '',
      hashtags: row.hashtags ?? [],
      status: row.status,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      postUrl: row.postUrl,
      externalPostId: row.externalPostId,
      notes: row.notes,
    }
  }
}