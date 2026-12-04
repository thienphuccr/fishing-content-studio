import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common'
import { Prisma, ScriptStatus } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import { CreateAnalyticsDto } from './dto/create-analytics.dto'
import { ANALYTICS_SORT_FIELDS, QueryAnalyticsDto } from './dto/query-analytics.dto'
import { QueryAnalyticsSummaryDto } from './dto/query-analytics-summary.dto'
import { UpdateAnalyticsDto } from './dto/update-analytics.dto'

type AnalyticsFilterQuery = Pick<QueryAnalyticsDto, 'search' | 'from' | 'to' | 'contentPostId' | 'platform'>

type ViewsByDayRow = { date: string | Date; views: number | bigint | string | null }

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: QueryAnalyticsDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where = this.buildAnalyticsWhere(userId, query)
    const [data, total] = await this.prisma.$transaction([
      this.prisma.postAnalytics.findMany({
        where,
        orderBy: orderByField(query.sort, ANALYTICS_SORT_FIELDS, 'recordedAt', query.order),
        skip,
        take,
      }),
      this.prisma.postAnalytics.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async summary(userId: string, query: QueryAnalyticsSummaryDto) {
    const where = this.buildAnalyticsWhere(userId, query)
    const [totals, viewsByDayRows, publishedScripts] = await Promise.all([
      this.prisma.postAnalytics.aggregate({
        where,
        _count: { _all: true },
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
      this.prisma.$queryRaw<ViewsByDayRow[]>(Prisma.sql`
        SELECT
          to_char(timezone('UTC', pa."recordedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
          COALESCE(SUM(pa.views), 0) AS views
        FROM "PostAnalytics" pa
        INNER JOIN "ContentPost" cp ON cp.id = pa."contentPostId"
        WHERE ${this.buildViewsByDayWhereSql(userId, query)}
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      this.prisma.script.count({ where: { userId, status: ScriptStatus.PUBLISHED } }),
    ])
    const sums = totals._sum
    return {
      totalRecords: jsonSafeInt(totals._count._all),
      publishedScripts,
      totalViews: jsonSafeInt(sums.views),
      totalLikes: jsonSafeInt(sums.likes),
      totalComments: jsonSafeInt(sums.comments),
      totalShares: jsonSafeInt(sums.shares),
      totalSaves: jsonSafeInt(sums.saves),
      totalClicks: jsonSafeInt(sums.clicks),
      totalOrders: jsonSafeInt(sums.orders),
      totalRevenue: jsonSafeInt(sums.revenue),
      viewsByDay: viewsByDayRows.map((row) => ({
        date: utcDayKey(row.date),
        views: jsonSafeInt(row.views),
      })),
    }
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.postAnalytics.findFirst({
      where: { id, contentPost: { userId } },
    })
    if (!row) throw new NotFoundException('Không tìm thấy bản ghi phân tích.')
    return row
  }

  async create(userId: string, dto: CreateAnalyticsDto) {
    const contentPostId = await this.ownedPostId(userId, dto.contentPostId)
    return this.prisma.postAnalytics.create({
      data: {
        contentPostId,
        recordedAt: dto.recordedAt ? new Date(dto.recordedAt) : new Date(),
        views: dto.views !== undefined ? dto.views : null,
        likes: dto.likes !== undefined ? dto.likes : null,
        comments: dto.comments !== undefined ? dto.comments : null,
        shares: dto.shares !== undefined ? dto.shares : null,
        saves: dto.saves !== undefined ? dto.saves : null,
        clicks: dto.clicks !== undefined ? dto.clicks : null,
        orders: dto.orders !== undefined ? dto.orders : null,
        revenue: dto.revenue !== undefined ? dto.revenue : null,
        notes: dto.notes ?? '',
      },
    })
  }

  async update(userId: string, id: string, dto: UpdateAnalyticsDto) {
    await this.get(userId, id)
    return this.prisma.postAnalytics.update({
      where: { id },
      data: {
        ...(dto.recordedAt !== undefined ? { recordedAt: new Date(dto.recordedAt) } : {}),
        ...(dto.views !== undefined ? { views: dto.views } : {}),
        ...(dto.likes !== undefined ? { likes: dto.likes } : {}),
        ...(dto.comments !== undefined ? { comments: dto.comments } : {}),
        ...(dto.shares !== undefined ? { shares: dto.shares } : {}),
        ...(dto.saves !== undefined ? { saves: dto.saves } : {}),
        ...(dto.clicks !== undefined ? { clicks: dto.clicks } : {}),
        ...(dto.orders !== undefined ? { orders: dto.orders } : {}),
        ...(dto.revenue !== undefined ? { revenue: dto.revenue } : {}),
        ...(dto.notes != null ? { notes: dto.notes } : {}),
      },
    })
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.postAnalytics.delete({ where: { id } })
    return { ok: true }
  }

  private buildAnalyticsWhere(userId: string, query: AnalyticsFilterQuery): Prisma.PostAnalyticsWhereInput {
    const recordedAt =
      query.from || query.to
        ? {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          }
        : undefined
    return {
      contentPost: {
        userId,
        ...(query.platform ? { platform: query.platform } : {}),
      },
      ...(query.contentPostId ? { contentPostId: query.contentPostId } : {}),
      ...(recordedAt ? { recordedAt } : {}),
      ...(query.search ? { notes: { contains: query.search, mode: 'insensitive' } } : {}),
    }
  }

  private buildViewsByDayWhereSql(userId: string, query: AnalyticsFilterQuery): Prisma.Sql {
    const parts: Prisma.Sql[] = [Prisma.sql`cp."userId" = ${userId}`]
    if (query.contentPostId) {
      parts.push(Prisma.sql`pa."contentPostId" = ${query.contentPostId}`)
    }
    if (query.platform) {
      parts.push(Prisma.sql`cp.platform = ${query.platform}::"PostPlatform"`)
    }
    if (query.from) {
      parts.push(Prisma.sql`pa."recordedAt" >= ${new Date(query.from)}`)
    }
    if (query.to) {
      parts.push(Prisma.sql`pa."recordedAt" <= ${new Date(query.to)}`)
    }
    if (query.search) {
      parts.push(Prisma.sql`pa.notes ILIKE ${`%${query.search}%`}`)
    }
    return Prisma.join(parts, ' AND ')
  }

  private async ownedPostId(userId: string, contentPostId: string) {
    const post = await this.prisma.contentPost.findFirst({ where: { id: contentPostId, userId } })
    if (!post) throw new BadRequestException('Content post does not belong to the current user.')
    return post.id
  }
}

function jsonSafeInt(value: unknown): number {
  if (value == null) return 0
  let numeric: number
  if (typeof value === 'bigint') numeric = Number(value)
  else if (typeof value === 'number') numeric = value
  else if (typeof value === 'string' && value.trim() !== '') numeric = Number(value)
  else return 0
  if (!Number.isFinite(numeric)) return 0
  if (numeric > Number.MAX_SAFE_INTEGER || numeric < Number.MIN_SAFE_INTEGER) {
    throw new InternalServerErrorException('Tổng hợp analytics vượt quá phạm vi số JSON an toàn.')
  }
  return Math.trunc(numeric)
}

function utcDayKey(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return value.slice(0, 10)
}
