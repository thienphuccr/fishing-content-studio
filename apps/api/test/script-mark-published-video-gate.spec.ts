import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ScriptStatus, UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { MARK_PUBLISH_NEED_READY_VIDEO } from '../src/modules/scripts/script-publish-video'
import { seedReadyVideoJob } from './helpers/seed-ready-video'

loadEnv({ path: '../../.env' })

const PASSWORD = 'MarkPubVideo901!'
const USER_A = 'mark-pub-vid-a@fishinglab.test'
const USER_B = 'mark-pub-vid-b@fishinglab.test'

type ScriptRow = {
  id: string
  status: ScriptStatus
  readyVideoForPublish?: boolean
  publishInfo: { publishedAt: string | null; tiktokUrl: string | null } | null
}

describe('Script mark-published video gate', () => {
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
    const a = await prisma.user.create({
      data: { email: USER_A, passwordHash, displayName: 'MPV A', role: UserRole.MEMBER },
    })
    await prisma.user.create({
      data: { email: USER_B, passwordHash, displayName: 'MPV B', role: UserRole.MEMBER },
    })
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('rejects APPROVED without any video job', async () => {
    const script = await createApproved(tokenA, 'No video')
    const res = await rawMark(script.id, tokenA, { confirm: true })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(String(body.message ?? '')).toContain(MARK_PUBLISH_NEED_READY_VIDEO)
    const detail = (await json('GET', `/scripts/${script.id}`, tokenA)) as ScriptRow
    expect(detail.readyVideoForPublish).toBe(false)
  })

  it('rejects when only QUEUED job exists', async () => {
    const script = await createApproved(tokenA, 'Queued only')
    await prisma.videoJob.create({
      data: {
        userId: userIdA,
        scriptId: script.id,
        status: VideoJobStatus.QUEUED,
        overlayText: '',
        narration: 'q',
        voiceName: 'vi-VN-HoaiMyNeural',
      },
    })
    expect((await json('GET', `/scripts/${script.id}`, tokenA) as ScriptRow).readyVideoForPublish).toBe(false)
    expect((await rawMark(script.id, tokenA, { confirm: true })).status).toBe(400)
  })

  it('allows APPROVED with PREVIEW_READY and output file', async () => {
    const script = await createApproved(tokenA, 'Ready')
    await seedReadyVideoJob(prisma, userIdA, script.id)
    expect((await json('GET', `/scripts/${script.id}`, tokenA) as ScriptRow).readyVideoForPublish).toBe(true)
    const marked = (await json('POST', `/scripts/${script.id}/mark-published`, tokenA, {
      confirm: true,
      publishedAt: '2026-11-22T09:00:00.000Z',
      tiktokUrl: 'https://www.tiktok.com/@demo/video/ready',
    })) as ScriptRow
    expect(marked.status).toBe('PUBLISHED')
  })

  it('uses older PREVIEW_READY when newest job is FAILED without file', async () => {
    const script = await createApproved(tokenA, 'Failed then ready')
    const good = await seedReadyVideoJob(prisma, userIdA, script.id)
    await prisma.videoJob.create({
      data: {
        userId: userIdA,
        scriptId: script.id,
        status: VideoJobStatus.FAILED,
        overlayText: '',
        narration: 'f',
        voiceName: 'vi-VN-HoaiMyNeural',
        lastError: 'fail',
      },
    })
    expect((await json('GET', `/scripts/${script.id}`, tokenA) as ScriptRow).readyVideoForPublish).toBe(true)
    const ok = await rawMark(script.id, tokenA, { confirm: true, publishedAt: '2026-11-22T09:30:00.000Z' })
    expect(ok.status).toBe(200)
    expect(good.scriptId).toBe(script.id)
  })

  it('does not count PREVIEW_READY job linked to another script', async () => {
    const scriptA = await createApproved(tokenA, 'Owner A')
    const scriptB = await createApproved(tokenA, 'Other script same user')
    await seedReadyVideoJob(prisma, userIdA, scriptA.id)
    const foreignJob = await prisma.videoJob.findFirst({
      where: { userId: userIdA, scriptId: scriptA.id },
      select: { id: true },
    })
    await prisma.videoJob.update({
      where: { id: foreignJob!.id },
      data: { scriptId: scriptB.id },
    })
    expect((await rawMark(scriptA.id, tokenA, { confirm: true })).status).toBe(400)
  })

  it('PUBLISHED update keeps publishedAt when omitted', async () => {
    const script = await createApproved(tokenA, 'Published keep time')
    await seedReadyVideoJob(prisma, userIdA, script.id)
    const firstAt = '2026-11-20T08:00:00.000Z'
    await json('POST', `/scripts/${script.id}/mark-published`, tokenA, {
      confirm: true,
      publishedAt: firstAt,
      tiktokUrl: 'https://www.tiktok.com/@demo/video/1',
    })
    const updated = (await json('POST', `/scripts/${script.id}/mark-published`, tokenA, {
      confirm: true,
      tiktokUrl: 'https://www.tiktok.com/@demo/video/2',
    })) as ScriptRow
    expect(updated.publishInfo?.publishedAt).toBe(firstAt)
    expect(updated.publishInfo?.tiktokUrl).toBe('https://www.tiktok.com/@demo/video/2')
  })

  async function createApproved(token: string, title: string) {
    const draft = (await json('POST', '/scripts', token, { title, scenes: [{ narration: 'n', duration: 2 }] })) as ScriptRow
    await json('PATCH', `/scripts/${draft.id}`, token, { status: 'REVIEW' })
    return (await json('PATCH', `/scripts/${draft.id}`, token, { status: 'APPROVED' })) as ScriptRow
  }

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
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(payload)}`)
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

  function rawMark(scriptId: string, token: string, body: unknown) {
    return raw('POST', `/scripts/${scriptId}/mark-published`, token, body)
  }
})