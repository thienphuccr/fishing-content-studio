import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { seedReadyVideoJob } from './helpers/seed-ready-video'

loadEnv({ path: '../../.env' })

const PASSWORD = 'PubSync8910!'
const USER = 'pub-sync@fishinglab.test'

type IdeaRow = { id: string; status: string; scriptCount: number; publishedScriptCount: number }
type VideoRow = {
  id: string
  script?: {
    id: string
    status: string
    publishInfo?: { publishedAt: string | null; tiktokUrl: string | null } | null
  } | null
}

describe('Idea and Video publish sync with Script PUBLISHED', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let token: string
  let userId: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: USER } })
    const user = await prisma.user.create({
      data: { email: USER, passwordHash, displayName: 'Pub Sync', role: UserRole.MEMBER },
    })
    userId = user.id
    token = (await login()).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER } })
    await app.close()
  })

  it('reflects partial published counts on ideas and publishInfo on linked video jobs', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'Chủ đề nhiều kịch bản publish',
      category: IdeaCategory.FISHING_TIPS,
    })
    const scriptA = await json('POST', '/scripts', {
      title: 'Kịch bản A',
      ideaId: idea.id,
      scenes: [{ narration: 'a', duration: 3 }],
    })
    const scriptB = await json('POST', '/scripts', {
      title: 'Kịch bản B',
      ideaId: idea.id,
      scenes: [{ narration: 'b', duration: 3 }],
    })
    await json('PATCH', `/scripts/${scriptA.id}`, { status: 'APPROVED' })
    await seedReadyVideoJob(prisma, userId, scriptA.id)

    const ideaBefore = (await json('GET', `/ideas/${idea.id}`)) as IdeaRow
    expect(ideaBefore.scriptCount).toBe(2)
    expect(ideaBefore.publishedScriptCount).toBe(0)
    expect(ideaBefore.status).toBe('IN_PRODUCTION')

    const publishedAt = '2026-11-21T08:00:00.000Z'
    const tiktokUrl = 'https://www.tiktok.com/@demo/video/sync'
    await json('POST', `/scripts/${scriptA.id}/mark-published`, {
      confirm: true,
      publishedAt,
      tiktokUrl,
    })

    const ideaMid = (await json('GET', `/ideas/${idea.id}`)) as IdeaRow
    expect(ideaMid.publishedScriptCount).toBe(1)
    expect(ideaMid.status).toBe('COMPLETED')

    const job = await prisma.videoJob.create({
      data: {
        userId: (await prisma.user.findFirstOrThrow({ where: { email: USER } })).id,
        scriptId: scriptA.id,
        renderKind: 'SCRIPT_IMAGES',
        status: 'PREVIEW_READY',
        overlayText: '',
        narration: 'sync',
        voiceName: 'vi-VN-HoaiMyNeural',
      },
    })

    const video = (await json('GET', `/video-jobs/${job.id}`)) as VideoRow
    expect(video.script?.status).toBe('PUBLISHED')
    expect(video.script?.publishInfo?.tiktokUrl).toBe(tiktokUrl)
    expect(video.script?.publishInfo?.publishedAt).toBe(publishedAt)

    const videoList = (await json('GET', `/video-jobs?scriptId=${scriptB.id}`)) as { data: VideoRow[] }
    expect(videoList.data.every((row) => row.script?.status !== 'PUBLISHED')).toBe(true)

    const ideaList = (await json('GET', '/ideas')) as { data: IdeaRow[] }
    const fromList = ideaList.data.find((row) => row.id === idea.id)
    expect(fromList?.publishedScriptCount).toBe(1)
    expect(fromList?.scriptCount).toBe(2)
  })

  async function login() {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: USER, password: PASSWORD }),
    })
    expect(response.ok).toBe(true)
    return response.json() as Promise<{ accessToken: string }>
  }

  async function json(method: string, path: string, body?: unknown) {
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