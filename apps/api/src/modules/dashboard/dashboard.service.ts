import { buildIdeasByContentPillarCounts, CONTENT_PILLARS, type ContentPillar } from '@fcs/shared'
import { Injectable } from '@nestjs/common'
import { IdeaCategory, PostPlatform, PostStatus, Prisma, ScriptStatus, VideoJobStatus } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'
import { PublishingSettingsService } from '../publishing/publishing-settings.service'

const ANALYTICS_WINDOW_DAYS = 14

const ALL_IDEA_CATEGORIES = Object.values(IdeaCategory)

type ViewsByDaySqlRow = {
  date: string | Date
  views: number | bigint | string | null
  record_count: number | bigint | string
}

export type DashboardAnalyticsDay = {
  date: string
  views: number | null
  hasData: boolean
  likes: number
  comments: number
  revenue: number
}

export type DashboardPublishingRow = {
  platform: PostPlatform
  published: number
  scheduled: number
  readyNotPublished: number
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

function countMap<T extends string>(rows: { key: T; count: number }[]) {
  return Object.fromEntries(rows.map((row) => [row.key, row.count])) as Record<T, number>
}

function jsonSafeInt(value: unknown): number {
  if (value == null) return 0
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'number') return Math.trunc(value)
  if (typeof value === 'string' && value.trim() !== '') return Math.trunc(Number(value))
  return 0
}

function utcDayKey(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return value.slice(0, 10)
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publishingSettings: PublishingSettingsService,
  ) {}

  async summary(userId: string) {
    const from = new Date()
    from.setUTCDate(from.getUTCDate() - (ANALYTICS_WINDOW_DAYS - 1))
    from.setUTCHours(0, 0, 0, 0)

    const enabledPlatforms = await this.publishingSettings.enabledPlatforms(userId)

    const [
      totalIdeas,
      ideasByStatus,
      ideasByCategory,
      totalScripts,
      publishedScripts,
      scriptsByStatus,
      postsByStatus,
      postsByPlatform,
      plannedPosts,
      publishedPosts,
      publishedPostsTiktok,
      publishedPostsFacebook,
      publishedPostsYoutube,
      totalProducts,
      productsByStatus,
      analyticsTotals,
      upcomingPosts,
      recentPosts,
      ideaPillarRows,
    ] = await Promise.all([
      this.prisma.idea.count({ where: { userId } }),
      this.prisma.idea.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
      this.prisma.idea.groupBy({ by: ['category'], where: { userId }, _count: { _all: true } }),
      this.prisma.script.count({ where: { userId } }),
      this.prisma.script.count({ where: { userId, status: ScriptStatus.PUBLISHED } }),
      this.prisma.script.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
      this.prisma.contentPost.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
      this.prisma.contentPost.groupBy({ by: ['platform'], where: { userId }, _count: { _all: true } }),
      this.prisma.contentPost.count({ where: { userId, status: PostStatus.PLANNED } }),
      this.prisma.contentPost.count({ where: { userId, status: PostStatus.PUBLISHED } }),
      this.prisma.contentPost.count({
        where: { userId, status: PostStatus.PUBLISHED, platform: PostPlatform.TIKTOK },
      }),
      this.prisma.contentPost.count({
        where: { userId, status: PostStatus.PUBLISHED, platform: PostPlatform.FACEBOOK_REELS },
      }),
      this.prisma.contentPost.count({
        where: { userId, status: PostStatus.PUBLISHED, platform: PostPlatform.YOUTUBE_SHORTS },
      }),
      this.prisma.product.count({ where: { userId } }),
      this.prisma.product.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
      this.prisma.postAnalytics.aggregate({
        where: { contentPost: { userId } },
        _sum: {
          views: true,
          likes: true,
          comments: true,
          shares: true,
          saves: true,
          clicks: true,
          orders: true,
          revenue: true,
        },
      }),
      this.prisma.contentPost.findMany({
        where: {
          userId,
          scheduledAt: { gte: new Date() },
          status: { notIn: [PostStatus.CANCELLED, PostStatus.FAILED] },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 8,
      }),
      this.prisma.contentPost.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 5,
      }),
      this.prisma.idea.findMany({
        where: { userId },
        select: { category: true, notes: true },
      }),
    ])

    const [publishingByPlatform, analyticsByDay, analyticsByDayByPlatform] = await Promise.all([
      this.buildPublishingTable(userId, enabledPlatforms),
      this.buildAnalyticsByDay(userId, from, undefined),
      this.buildAnalyticsByDayForPlatforms(userId, from, enabledPlatforms),
    ])
    const readyNotPublishedByPlatform = Object.fromEntries(
      publishingByPlatform.map((row) => [row.platform, row.readyNotPublished]),
    ) as Record<PostPlatform, number>

    const totals = analyticsTotals._sum
    const ideasByCategoryFull = Object.fromEntries(
      ALL_IDEA_CATEGORIES.map((category) => [
        category,
        ideasByCategory.find((row) => row.category === category)?._count._all ?? 0,
      ]),
    ) as Record<IdeaCategory, number>

    const { counts: ideasByContentPillar, unassigned: ideasUnassignedContentPillar } =
      buildIdeasByContentPillarCounts(ideaPillarRows)
    const ideasByContentPillarOrdered = Object.fromEntries(
      CONTENT_PILLARS.map((pillar) => [pillar, ideasByContentPillar[pillar as ContentPillar] ?? 0]),
    ) as Record<ContentPillar, number>

    return {
      totalIdeas,
      totalScripts,
      publishedScripts,
      plannedPosts,
      publishedPosts,
      enabledPlatforms,
      publishingByPlatform,
      publishedPostsByPlatform: {
        TIKTOK: publishedPostsTiktok,
        FACEBOOK_REELS: publishedPostsFacebook,
        YOUTUBE_SHORTS: publishedPostsYoutube,
      },
      readyNotPublishedByPlatform,
      totalProducts,
      totalViews: totals.views ?? 0,
      totalLikes: totals.likes ?? 0,
      totalComments: totals.comments ?? 0,
      totalShares: totals.shares ?? 0,
      totalSaves: totals.saves ?? 0,
      totalClicks: totals.clicks ?? 0,
      totalOrders: totals.orders ?? 0,
      totalRevenue: totals.revenue ?? 0,
      ideasByStatus: countMap(ideasByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      ideasByCategory: ideasByCategoryFull,
      ideasByContentPillar: ideasByContentPillarOrdered,
      ideasUnassignedContentPillar,
      scriptsByStatus: countMap(scriptsByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      postsByStatus: countMap(postsByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      postsByPlatform: countMap(postsByPlatform.map((row) => ({ key: row.platform, count: row._count._all }))),
      productsByStatus: countMap(productsByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      analyticsByDay,
      analyticsByDayByPlatform,
      upcomingPosts,
      recentPosts,
    }
  }

  private async buildPublishingTable(
    userId: string,
    enabledPlatforms: PostPlatform[],
  ): Promise<DashboardPublishingRow[]> {
    const rows: DashboardPublishingRow[] = []
    for (const platform of enabledPlatforms) {
      const [published, scheduled] = await Promise.all([
        this.prisma.contentPost.count({
          where: { userId, platform, status: PostStatus.PUBLISHED },
        }),
        this.prisma.contentPost.count({
          where: {
            userId,
            platform,
            scheduledAt: { not: null },
            status: { notIn: [PostStatus.PUBLISHED, PostStatus.CANCELLED, PostStatus.FAILED] },
          },
        }),
      ])
      rows.push({ platform, published, scheduled, readyNotPublished: 0 })
    }
    const readyCounts = await this.countReadyNotPublishedByPlatform(userId, enabledPlatforms)
    return rows.map((row) => ({ ...row, readyNotPublished: readyCounts[row.platform] ?? 0 }))
  }

  /** Video PREVIEW_READY (kịch bản đã duyệt/đã đăng) chưa publish và chưa có lịch trên nền tảng. */
  private async countReadyNotPublishedByPlatform(userId: string, platforms: PostPlatform[]) {
    const readyRows = await this.prisma.videoJob.findMany({
      where: {
        userId,
        status: VideoJobStatus.PREVIEW_READY,
        scriptId: { not: null },
        script: { status: { in: [ScriptStatus.APPROVED, ScriptStatus.PUBLISHED] } },
      },
      select: { scriptId: true },
      distinct: ['scriptId'],
    })
    const readyScriptIds = readyRows.map((row) => row.scriptId).filter((id): id is string => Boolean(id))

    const base = Object.fromEntries(platforms.map((p) => [p, 0])) as Record<PostPlatform, number>
    if (readyScriptIds.length === 0) return base

    const posts = await this.prisma.contentPost.findMany({
      where: { userId, scriptId: { in: readyScriptIds } },
      select: { scriptId: true, platform: true, status: true, scheduledAt: true },
    })
    const byScript = new Map<string, Map<PostPlatform, (typeof posts)[number]>>()
    for (const post of posts) {
      if (!post.scriptId) continue
      const bucket = byScript.get(post.scriptId) ?? new Map()
      if (!bucket.has(post.platform)) bucket.set(post.platform, post)
      byScript.set(post.scriptId, bucket)
    }

    for (const platform of platforms) {
      let count = 0
      for (const scriptId of readyScriptIds) {
        const post = byScript.get(scriptId)?.get(platform)
        const published = post?.status === PostStatus.PUBLISHED
        const scheduled = Boolean(post?.scheduledAt)
        if (!published && !scheduled) count += 1
      }
      base[platform] = count
    }
    return base
  }

  private async buildAnalyticsByDayForPlatforms(
    userId: string,
    from: Date,
    platforms: PostPlatform[],
  ): Promise<Partial<Record<PostPlatform, DashboardAnalyticsDay[]>>> {
    const out: Partial<Record<PostPlatform, DashboardAnalyticsDay[]>> = {}
    await Promise.all(
      platforms.map(async (platform) => {
        out[platform] = await this.buildAnalyticsByDay(userId, from, platform)
      }),
    )
    return out
  }

  private async buildAnalyticsByDay(
    userId: string,
    from: Date,
    platform?: PostPlatform,
  ): Promise<DashboardAnalyticsDay[]> {
    const platformSql = platform ? Prisma.sql`AND cp.platform = ${platform}::"PostPlatform"` : Prisma.empty
    const rows = await this.prisma.$queryRaw<ViewsByDaySqlRow[]>(Prisma.sql`
      SELECT
        to_char(timezone('UTC', pa."recordedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
        COALESCE(SUM(pa.views), 0) AS views,
        COUNT(*)::int AS record_count
      FROM "PostAnalytics" pa
      INNER JOIN "ContentPost" cp ON cp.id = pa."contentPostId"
      WHERE cp."userId" = ${userId}
        AND pa."recordedAt" >= ${from}
        ${platformSql}
      GROUP BY 1
      ORDER BY 1 ASC
    `)

    const byDay = new Map<string, { views: number; recordCount: number }>()
    for (const row of rows) {
      const key = utcDayKey(row.date)
      byDay.set(key, { views: jsonSafeInt(row.views), recordCount: jsonSafeInt(row.record_count) })
    }

    const series: DashboardAnalyticsDay[] = []
    for (let i = 0; i < ANALYTICS_WINDOW_DAYS; i += 1) {
      const date = new Date(from)
      date.setUTCDate(from.getUTCDate() + i)
      const key = dayKey(date)
      const bucket = byDay.get(key)
      series.push({
        date: key,
        hasData: Boolean(bucket && bucket.recordCount > 0),
        views: bucket && bucket.recordCount > 0 ? bucket.views : null,
        likes: 0,
        comments: 0,
        revenue: 0,
      })
    }
    return series
  }
}