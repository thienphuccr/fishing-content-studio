import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaSource, UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'CleanupSafePass1!'
const USER = 'cleanup-safe@fishinglab.test'

describe('Workspace cleanup preview (5.6.1)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let token: string
  let userId: string
  const prevExecute = process.env.WORKSPACE_CLEANUP_EXECUTE

  beforeAll(async () => {
    delete process.env.WORKSPACE_CLEANUP_EXECUTE
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: USER } })
    const user = await prisma.user.create({
      data: { email: USER, passwordHash, displayName: 'Cleanup', role: UserRole.MEMBER },
    })
    userId = user.id
    token = (await login(USER)).accessToken
  })

  afterAll(async () => {
    await app.close()
    if (prevExecute === undefined) delete process.env.WORKSPACE_CLEANUP_EXECUTE
    else process.env.WORKSPACE_CLEANUP_EXECUTE = prevExecute
  })

  it('preview excludes [QA] title scripts by default', async () => {
    await prisma.script.create({
      data: {
        userId,
        title: '[QA] Kịch bản thật nhầm',
        status: 'DRAFT',
      },
    })
    const preview = await json('POST', '/workspace/cleanup/preview', token, {})
    expect(preview.scripts.some((s: { title: string }) => s.title.includes('[QA]'))).toBe(false)
    expect(preview.executeAllowed).toBe(false)
  })

  it('lists [FCS-TEST] script with relations and blocks active job', async () => {
    const script = await prisma.script.create({
      data: {
        userId,
        title: '[FCS-TEST] render block',
        status: 'DRAFT',
        scenes: { create: { sceneOrder: 1, duration: 3, narration: 'x', visualDescription: 'y' } },
      },
      include: { scenes: true },
    })
    await prisma.videoJob.create({
      data: {
        userId,
        scriptId: script.id,
        renderKind: 'SCRIPT_IMAGES',
        status: VideoJobStatus.RENDERING,
      },
    })
    const preview = await json('POST', '/workspace/cleanup/preview', token, {})
    const row = preview.scripts.find((s: { id: string }) => s.id === script.id)
    expect(row).toBeTruthy()
    expect(row.eligible).toBe(false)
    expect(row.blockReason).toMatch(/VideoJob/)
    expect(row.related.sceneCount).toBe(1)
    expect(row.related.videoJobs.length).toBe(1)
  })

  it('blocks execute without WORKSPACE_CLEANUP_EXECUTE', async () => {
    const res = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/workspace/cleanup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true }),
    })
    expect(res.status).toBe(403)
  })

  it('includes DEMO ideas only when includeDemoIdeas=true', async () => {
    await prisma.idea.create({
      data: { userId, title: 'Demo idea', source: IdeaSource.DEMO, category: 'FISHING_TIPS' },
    })
    const off = await json('POST', '/workspace/cleanup/preview', token, { includeDemoIdeas: false })
    expect(off.ideas.length).toBe(0)
    const on = await json('POST', '/workspace/cleanup/preview', token, { includeDemoIdeas: true })
    expect(on.ideas.length).toBeGreaterThan(0)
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

  async function json(method: string, path: string, tok: string, body: unknown) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(`${method} ${path} ${response.status} ${JSON.stringify(data)}`)
    return data
  }
})