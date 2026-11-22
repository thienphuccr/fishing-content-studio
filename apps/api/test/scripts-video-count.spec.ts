import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step5714VideoCount!'
const USER_A = 'step5714-a@fishinglab.test'
const USER_B = 'step5714-b@fishinglab.test'

type ScriptRow = {
  id: string
  videoCount: number
  linkedVideoId: string | null
}

type VideoRow = {
  id: string
  script?: { id: string; title: string; idea?: { id: string; title: string } | null }
}

type Page<T> = { data: T[]; pagination: { page: number; limit: number; total: number; totalPages: number } }

describe('Script videoCount & video job traceability', () => {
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
      prisma.user.create({ data: { email: USER_A, passwordHash, displayName: '5714 A', role: UserRole.MEMBER } }),
      prisma.user.create({ data: { email: USER_B, passwordHash, displayName: '5714 B', role: UserRole.MEMBER } }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('counts only PREVIEW_READY jobs and returns idea/script on video list', async () => {
    const idea = await json('POST', '/ideas', tokenA, {
      title: 'Chủ đề nguồn video',
      category: IdeaCategory.FISHING_TIPS,
    })
    const script0 = await json('POST', '/scripts', tokenA, {
      title: 'Script chưa video',
      ideaId: idea.id,
      scenes: [{ narration: 'a', duration: 3 }],
    })
    const script1 = await json('POST', '/scripts', tokenA, {
      title: 'Script một video',
      ideaId: idea.id,
      scenes: [{ narration: 'b', duration: 3 }],
    })
    const scriptN = await json('POST', '/scripts', tokenA, {
      title: 'Script nhiều video',
      scenes: [{ narration: 'c', duration: 3 }],
    })

    const jobReady = await prisma.videoJob.create({
      data: { userId: userIdA, scriptId: script1.id, status: VideoJobStatus.PREVIEW_READY },
    })
    const jobN1 = await prisma.videoJob.create({
      data: { userId: userIdA, scriptId: scriptN.id, status: VideoJobStatus.PREVIEW_READY },
    })
    const jobN2 = await prisma.videoJob.create({
      data: { userId: userIdA, scriptId: scriptN.id, status: VideoJobStatus.PREVIEW_READY },
    })
    await prisma.videoJob.create({
      data: { userId: userIdA, scriptId: script0.id, status: VideoJobStatus.FAILED, lastError: 'fail' },
    })
    await prisma.videoJob.create({
      data: { userId: userIdA, scriptId: script0.id, status: VideoJobStatus.QUEUED },
    })

    const scripts = (await json('GET', '/scripts?search=Script', tokenA)) as Page<ScriptRow>
    const row0 = scripts.data.find((r) => r.id === script0.id)!
    const row1 = scripts.data.find((r) => r.id === script1.id)!
    const rowN = scripts.data.find((r) => r.id === scriptN.id)!
    expect(row0.videoCount).toBe(0)
    expect(row1.videoCount).toBe(1)
    expect(row1.linkedVideoId).toBe(jobReady.id)
    expect(rowN.videoCount).toBe(2)
    expect(rowN.linkedVideoId).toBeNull()

    const videos = (await json('GET', `/video-jobs?scriptId=${script1.id}`, tokenA)) as Page<VideoRow>
    expect(videos.data).toHaveLength(1)
    expect(videos.data[0]?.script?.title).toBe('Script một video')
    expect(videos.data[0]?.script?.idea?.title).toBe('Chủ đề nguồn video')

    const foreignListed = (await json('GET', `/video-jobs?scriptId=${scriptN.id}`, tokenB)) as Page<VideoRow>
    expect(foreignListed.data).toHaveLength(0)

    const filtered = (await json('GET', `/video-jobs?scriptId=${scriptN.id}`, tokenA)) as Page<{ id: string }>
    expect(filtered.pagination.total).toBe(2)
    expect(new Set(filtered.data.map((j) => j.id))).toEqual(new Set([jobN1.id, jobN2.id]))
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
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const payload = await response.json()
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}`)
    return payload
  }
})