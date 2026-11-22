import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PostPlatform, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'SummaryApiPass1!'
const USER_A = 'summary-a@fishinglab.test'
const USER_B = 'summary-b@fishinglab.test'

type Page<T> = {
  data: T[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

type AnalyticsSummary = {
  totalRecords: number
  publishedScripts: number
  totalViews: number
  totalLikes: number
  totalComments: number
  totalShares: number
  totalSaves: number
  totalClicks: number
  totalOrders: number
  totalRevenue: number
  viewsByDay: { date: string; views: number }[]
}

const EMPTY_SUMMARY: Omit<AnalyticsSummary, 'viewsByDay'> = {
  totalRecords: 0,
  publishedScripts: 0,
  totalViews: 0,
  totalLikes: 0,
  totalComments: 0,
  totalShares: 0,
  totalSaves: 0,
  totalClicks: 0,
  totalOrders: 0,
  totalRevenue: 0,
}

describe('GET /analytics/summary', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let userIdB: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a, b] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: 'Summary A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: 'Summary B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    userIdB = b.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('serves /analytics/summary before /analytics/:id', async () => {
    const response = await raw('GET', '/analytics/summary', tokenA)
    expect(response.status).toBe(200)
    const body = (await response.json()) as AnalyticsSummary
    expect(Array.isArray(body.viewsByDay)).toBe(true)
  })

  it('rejects client-supplied userId', async () => {
    const response = await raw('GET', `/analytics/summary?userId=${userIdB}`, tokenA)
    expect(response.status).toBe(400)
  })

  it('returns zero totals and an empty chart when there is no data', async () => {
    const post = await json('POST', '/calendar', tokenA, {
      title: 'summary-empty',
      platform: PostPlatform.TIKTOK,
    })
    const summary = await summaryJson(tokenA, `contentPostId=${post.id}`)
    expect(summary).toMatchObject(EMPTY_SUMMARY)
    expect(summary.viewsByDay).toEqual([])
    assertJsonNumbers(summary)
  })

  it('does not leak user A aggregates to user B', async () => {
    const postA = await json('POST', '/calendar', tokenA, {
      title: 'summary-owned-A',
      platform: PostPlatform.TIKTOK,
    })
    const postB = await json('POST', '/calendar', tokenB, {
      title: 'summary-owned-B',
      platform: PostPlatform.YOUTUBE_SHORTS,
    })
    await prisma.postAnalytics.create({
      data: {
        contentPostId: postA.id,
        recordedAt: new Date('2026-06-01T12:00:00.000Z'),
        views: 40,
        likes: 5,
        comments: 2,
        shares: 1,
        saves: 3,
        clicks: 4,
        orders: 1,
        revenue: 1500,
        notes: 'owned-A',
      },
    })
    await prisma.postAnalytics.create({
      data: {
        contentPostId: postB.id,
        recordedAt: new Date('2026-06-01T12:00:00.000Z'),
        views: 99,
        likes: 9,
        revenue: 9000,
        notes: 'owned-B',
      },
    })

    const summaryA = await summaryJson(tokenA, `contentPostId=${postA.id}`)
    const summaryB = await summaryJson(tokenB, `contentPostId=${postB.id}`)
    const leakedToB = await summaryJson(tokenB, `contentPostId=${postA.id}`)
    const leakedToA = await summaryJson(tokenA, `contentPostId=${postB.id}`)

    expect(summaryA.totalViews).toBe(40)
    expect(summaryA.totalRevenue).toBe(1500)
    expect(summaryB.totalViews).toBe(99)
    expect(summaryB.totalRevenue).toBe(9000)
    expect(leakedToB).toMatchObject(EMPTY_SUMMARY)
    expect(leakedToA).toMatchObject(EMPTY_SUMMARY)
  })

  it('filters by search, from/to, and contentPostId the same way as list', async () => {
    const post1 = await json('POST', '/calendar', tokenA, {
      title: 'summary-filter-1',
      platform: PostPlatform.TIKTOK,
    })
    const post2 = await json('POST', '/calendar', tokenA, {
      title: 'summary-filter-2',
      platform: PostPlatform.FACEBOOK_REELS,
    })
    await prisma.postAnalytics.createMany({
      data: [
        {
          contentPostId: post1.id,
          recordedAt: new Date('2026-07-10T12:00:00.000Z'),
          views: 10,
          likes: 1,
          revenue: 1000,
          notes: 'hook-marker bait',
        },
        {
          contentPostId: post1.id,
          recordedAt: new Date('2026-07-20T12:00:00.000Z'),
          views: 20,
          likes: 2,
          revenue: 2500,
          notes: 'other notes',
        },
        {
          contentPostId: post2.id,
          recordedAt: new Date('2026-07-20T12:00:00.000Z'),
          views: 30,
          likes: 3,
          revenue: 300,
          notes: 'hook-marker other post',
        },
      ],
    })

    const from = '2026-07-15T00:00:00.000Z'
    const to = '2026-07-25T23:59:59.999Z'
    const dateQuery = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`

    const byDate = await summaryJson(tokenA, `contentPostId=${post1.id}&${dateQuery}`)
    expect(byDate.totalRecords).toBe(1)
    expect(byDate.totalViews).toBe(20)
    expect(byDate.totalRevenue).toBe(2500)

    const bySearch = await summaryJson(tokenA, `contentPostId=${post1.id}&search=hook-marker`)
    expect(bySearch.totalRecords).toBe(1)
    expect(bySearch.totalViews).toBe(10)
    expect(bySearch.totalRevenue).toBe(1000)

    const byPost = await summaryJson(tokenA, `contentPostId=${post2.id}`)
    expect(byPost.totalRecords).toBe(1)
    expect(byPost.totalViews).toBe(30)

    const listByDate = (await json(
      'GET',
      `/analytics?contentPostId=${post1.id}&${dateQuery}&limit=100`,
      tokenA,
    )) as Page<{ views: number; revenue: number }>
    expect(listByDate.pagination.total).toBe(byDate.totalRecords)
    expect(sumField(listByDate.data, 'views')).toBe(byDate.totalViews)
    expect(sumField(listByDate.data, 'revenue')).toBe(byDate.totalRevenue)

    const listBySearch = (await json(
      'GET',
      `/analytics?contentPostId=${post1.id}&search=hook-marker&limit=100`,
      tokenA,
    )) as Page<{ views: number }>
    expect(listBySearch.pagination.total).toBe(bySearch.totalRecords)
    expect(sumField(listBySearch.data, 'views')).toBe(bySearch.totalViews)

    const listByPost = (await json('GET', `/analytics?contentPostId=${post2.id}&limit=100`, tokenA)) as Page<{
      views: number
    }>
    expect(listByPost.pagination.total).toBe(byPost.totalRecords)
    expect(sumField(listByPost.data, 'views')).toBe(byPost.totalViews)
  })

  it('treats from/to as inclusive timestamps, not end-of-day expansion', async () => {
    const post = await json('POST', '/calendar', tokenA, {
      title: 'summary-date-bounds',
      platform: PostPlatform.TIKTOK,
    })
    await prisma.postAnalytics.create({
      data: {
        contentPostId: post.id,
        recordedAt: new Date('2026-03-05T15:00:00.000Z'),
        views: 17,
        notes: 'afternoon',
      },
    })

    const dateOnly = await summaryJson(tokenA, `contentPostId=${post.id}&from=2026-03-05&to=2026-03-05`)
    expect(dateOnly.totalRecords).toBe(0)
    expect(dateOnly.totalViews).toBe(0)

    const listDateOnly = (await json(
      'GET',
      `/analytics?contentPostId=${post.id}&from=2026-03-05&to=2026-03-05`,
      tokenA,
    )) as Page<unknown>
    expect(listDateOnly.pagination.total).toBe(0)

    const wholeUtcDay = await summaryJson(
      tokenA,
      `contentPostId=${post.id}&from=${encodeURIComponent('2026-03-05T00:00:00.000Z')}&to=${encodeURIComponent('2026-03-05T23:59:59.999Z')}`,
    )
    expect(wholeUtcDay.totalRecords).toBe(1)
    expect(wholeUtcDay.totalViews).toBe(17)
  })

  it('sums multiple records on the same UTC day and sorts viewsByDay ascending', async () => {
    const post = await json('POST', '/calendar', tokenA, {
      title: 'summary-same-day',
      platform: PostPlatform.TIKTOK,
    })
    await prisma.postAnalytics.createMany({
      data: [
        {
          contentPostId: post.id,
          recordedAt: new Date('2026-04-01T01:00:00.000Z'),
          views: 3,
          notes: 'same-day-1',
        },
        {
          contentPostId: post.id,
          recordedAt: new Date('2026-04-01T22:00:00.000Z'),
          views: 5,
          notes: 'same-day-2',
        },
        {
          contentPostId: post.id,
          recordedAt: new Date('2026-04-02T08:00:00.000Z'),
          views: 7,
          notes: 'next-day',
        },
      ],
    })

    const summary = await summaryJson(tokenA, `contentPostId=${post.id}`)
    expect(summary.totalRecords).toBe(3)
    expect(summary.totalViews).toBe(15)
    expect(summary.viewsByDay).toEqual([
      { date: '2026-04-01', views: 8 },
      { date: '2026-04-02', views: 7 },
    ])
    expect(summary.viewsByDay.some((row) => row.views === 0)).toBe(false)
  })

  it('aggregates more than 100 records beyond list pagination', async () => {
    const post = await json('POST', '/calendar', tokenA, {
      title: 'summary-over-100',
      platform: PostPlatform.TIKTOK,
    })
    const day1 = Array.from({ length: 50 }, () => ({
      contentPostId: post.id,
      recordedAt: new Date('2026-05-01T10:00:00.000Z'),
      views: 2,
      likes: 1,
      revenue: 100,
      notes: 'bulk-day-1',
    }))
    const day2 = Array.from({ length: 50 }, () => ({
      contentPostId: post.id,
      recordedAt: new Date('2026-05-02T10:00:00.000Z'),
      views: 3,
      likes: 0,
      revenue: 200,
      notes: 'bulk-day-2',
    }))
    const day3 = Array.from({ length: 10 }, () => ({
      contentPostId: post.id,
      recordedAt: new Date('2026-05-03T10:00:00.000Z'),
      views: 4,
      likes: 0,
      revenue: 0,
      notes: 'bulk-day-3',
    }))
    await prisma.postAnalytics.createMany({ data: [...day1, ...day2, ...day3] })

    const summary = await summaryJson(tokenA, `contentPostId=${post.id}`)
    expect(summary.totalRecords).toBe(110)
    expect(summary.totalViews).toBe(50 * 2 + 50 * 3 + 10 * 4)
    expect(summary.totalLikes).toBe(50)
    expect(summary.totalRevenue).toBe(50 * 100 + 50 * 200)
    expect(summary.viewsByDay).toEqual([
      { date: '2026-05-01', views: 100 },
      { date: '2026-05-02', views: 150 },
      { date: '2026-05-03', views: 40 },
    ])
    assertJsonNumbers(summary)

    const page1 = (await json('GET', `/analytics?contentPostId=${post.id}&limit=100&page=1`, tokenA)) as Page<{
      views: number
    }>
    expect(page1.data).toHaveLength(100)
    expect(page1.pagination.total).toBe(110)
    expect(sumField(page1.data, 'views')).not.toBe(summary.totalViews)
    expect(page1.pagination.total).toBe(summary.totalRecords)
  })

  it('sums integer VND revenue without decimal coercion', async () => {
    const post = await json('POST', '/calendar', tokenA, {
      title: 'summary-revenue',
      platform: PostPlatform.TIKTOK,
    })
    await prisma.postAnalytics.createMany({
      data: [
        {
          contentPostId: post.id,
          recordedAt: new Date('2026-08-01T10:00:00.000Z'),
          revenue: 1000,
          views: 1,
          notes: 'vnd-a',
        },
        {
          contentPostId: post.id,
          recordedAt: new Date('2026-08-01T11:00:00.000Z'),
          revenue: 2500,
          views: 1,
          notes: 'vnd-b',
        },
      ],
    })
    const summary = await summaryJson(tokenA, `contentPostId=${post.id}`)
    expect(summary.totalRevenue).toBe(3500)
    expect(Number.isInteger(summary.totalRevenue)).toBe(true)
    expect(typeof summary.totalRevenue).toBe('number')
  })

  async function login(email: string) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    })
    expect(response.ok).toBe(true)
    return response.json() as Promise<{ accessToken: string }>
  }

  async function raw(method: string, path: string, token: string, body?: unknown) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  async function json(method: string, path: string, token: string, body?: unknown) {
    const response = await raw(method, path, token, body)
    const payload = await response.json()
    if (!response.ok) {
      throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(payload)}`)
    }
    return payload
  }

  async function summaryJson(token: string, query = '') {
    const path = query ? `/analytics/summary?${query}` : '/analytics/summary'
    return (await json('GET', path, token)) as AnalyticsSummary
  }
})

function sumField<T extends Record<string, number>>(rows: T[], field: keyof T) {
  return rows.reduce((sum, row) => sum + row[field], 0)
}

function assertJsonNumbers(summary: AnalyticsSummary) {
  const keys = [
    'totalRecords',
    'totalViews',
    'totalLikes',
    'totalComments',
    'totalShares',
    'totalSaves',
    'totalClicks',
    'totalOrders',
    'totalRevenue',
  ] as const
  for (const key of keys) {
    expect(typeof summary[key]).toBe('number')
  }
  for (const row of summary.viewsByDay) {
    expect(typeof row.date).toBe('string')
    expect(row.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(typeof row.views).toBe('number')
  }
}
