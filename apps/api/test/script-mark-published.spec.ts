import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ScriptStatus, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { seedReadyVideoJob } from './helpers/seed-ready-video'

loadEnv({ path: '../../.env' })

const PASSWORD = 'MarkPubStep9001!'
const USER_A = 'mark-pub-a@fishinglab.test'
const USER_B = 'mark-pub-b@fishinglab.test'

type ScriptRow = {
  id: string
  status: ScriptStatus
  publishInfo: { publishedAt: string | null; tiktokUrl: string | null; contentPostId: string | null } | null
}

type Page<T> = { data: T[]; pagination: { total: number } }

describe('Script mark published (TikTok manual)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a] = await Promise.all([
      prisma.user.create({ data: { email: USER_A, passwordHash, displayName: 'MP A', role: UserRole.MEMBER } }),
      prisma.user.create({ data: { email: USER_B, passwordHash, displayName: 'MP B', role: UserRole.MEMBER } }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('marks APPROVED script as PUBLISHED with ContentPost, filters list, blocks other user and invalid URL', async () => {
    const draft = (await json('POST', '/scripts', tokenA, { title: 'Chưa duyệt' })) as ScriptRow
    const reject = await raw('POST', `/scripts/${draft.id}/mark-published`, tokenA, { confirm: true })
    expect(reject.status).toBe(400)

    const approved = (await json('PATCH', `/scripts/${draft.id}`, tokenA, { status: 'REVIEW' })) as ScriptRow
    await json('PATCH', `/scripts/${approved.id}`, tokenA, { status: 'APPROVED' })
    await seedReadyVideoJob(prisma, userIdA, approved.id)

    const noConfirm = await raw('POST', `/scripts/${approved.id}/mark-published`, tokenA, {
      confirm: false,
    })
    expect(noConfirm.status).toBeGreaterThanOrEqual(400)

    const publishedAt = '2026-11-20T10:30:00.000Z'
    const url = 'https://www.tiktok.com/@demo/video/1'
    const marked = (await json('POST', `/scripts/${approved.id}/mark-published`, tokenA, {
      confirm: true,
      publishedAt,
      tiktokUrl: url,
    })) as ScriptRow

    expect(marked.status).toBe('PUBLISHED')
    expect(marked.publishInfo?.tiktokUrl).toBe(url)
    expect(marked.publishInfo?.publishedAt).toBe(publishedAt)

    const posts = await prisma.contentPost.findMany({
      where: { userId: userIdA, scriptId: approved.id, platform: 'TIKTOK', status: 'PUBLISHED' },
    })
    expect(posts).toHaveLength(1)
    expect(posts[0]?.postUrl).toBe(url)

    const badUrl = await raw('POST', `/scripts/${approved.id}/mark-published`, tokenA, {
      confirm: true,
      tiktokUrl: 'not-a-url',
    })
    expect(badUrl.status).toBe(400)

    const otherUser = await raw('POST', `/scripts/${approved.id}/mark-published`, tokenB, { confirm: true })
    expect(otherUser.status).toBe(404)

    const list = (await json('GET', '/scripts?status=PUBLISHED', tokenA)) as Page<ScriptRow>
    expect(list.data.some((row) => row.id === approved.id)).toBe(true)

    const patchStatus = await raw('PATCH', `/scripts/${approved.id}`, tokenA, { status: 'PUBLISHED' })
    expect(patchStatus.status).toBe(400)

    const updatedUrl = 'https://www.tiktok.com/@demo/video/2'
    const updated = (await json('POST', `/scripts/${approved.id}/mark-published`, tokenA, {
      confirm: true,
      tiktokUrl: updatedUrl,
    })) as ScriptRow
    expect(updated.publishInfo?.tiktokUrl).toBe(updatedUrl)
    const postsAfter = await prisma.contentPost.count({
      where: { userId: userIdA, scriptId: approved.id, platform: 'TIKTOK', status: 'PUBLISHED' },
    })
    expect(postsAfter).toBe(1)
  })

  it('includes publishedScripts in dashboard and analytics summary', async () => {
    const dashboard = (await json('GET', '/dashboard', tokenA)) as { publishedScripts: number }
    expect(dashboard.publishedScripts).toBeGreaterThanOrEqual(1)
    const analytics = (await json('GET', '/analytics/summary', tokenA)) as { publishedScripts: number }
    expect(analytics.publishedScripts).toBeGreaterThanOrEqual(1)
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

  async function json(method: string, path: string, token: string, body?: unknown) {
    const response = await raw(method, path, token, body)
    const payload = await response.json()
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}`)
    return payload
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
})