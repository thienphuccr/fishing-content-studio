import { Injectable } from '@nestjs/common'
import { PostStatus, ScriptStatus } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'

const ANALYTICS_WINDOW_DAYS = 14

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

function countMap<T extends string>(rows: { key: T; count: number }[]) {
  return Object.fromEntries(rows.map((row) => [row.key, row.count])) as Record<T, number>
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const from = new Date()
    from.setUTCDate(from.getUTCDate() - (ANALYTICS_WINDOW_DAYS - 1))
    from.setUTCHours(0, 0, 0, 0)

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
      totalProducts,
      productsByStatus,
      analyticsTotals,
      analyticsRows,
      upcomingPosts,
      recentPosts,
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
      this.prisma.postAnalytics.findMany({
        where: { contentPost: { userId }, recordedAt: { gte: from } },
        select: {
          recordedAt: true,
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
    ])

    const totals = analyticsTotals._sum
    const byDay = new Map<string, { date: string; views: number; likes: number; comments: number; revenue: number }>()
    for (let i = 0; i < ANALYTICS_WINDOW_DAYS; i += 1) {
      const date = new Date(from)
      date.setUTCDate(from.getUTCDate() + i)
      const key = dayKey(date)
      byDay.set(key, { date: key, views: 0, likes: 0, comments: 0, revenue: 0 })
    }
    for (const row of analyticsRows) {
      const key = dayKey(row.recordedAt)
      const bucket = byDay.get(key)
      if (!bucket) continue
      bucket.views += row.views
      bucket.likes += row.likes
      bucket.comments += row.comments
      bucket.revenue += row.revenue
    }

    return {
      totalIdeas,
      totalScripts,
      publishedScripts,
      plannedPosts,
      publishedPosts,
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
      ideasByCategory: countMap(ideasByCategory.map((row) => ({ key: row.category, count: row._count._all }))),
      scriptsByStatus: countMap(scriptsByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      postsByStatus: countMap(postsByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      postsByPlatform: countMap(postsByPlatform.map((row) => ({ key: row.platform, count: row._count._all }))),
      productsByStatus: countMap(productsByStatus.map((row) => ({ key: row.status, count: row._count._all }))),
      analyticsByDay: [...byDay.values()],
      upcomingPosts,
      recentPosts,
    }
  }
}
