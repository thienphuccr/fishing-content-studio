import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole, VideoJobRenderKind } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { jobOutputFile } from '../src/modules/video-jobs/storage-paths'

loadEnv({ path: '../../.env' })

describe('VideoJob traceability (5.6.1)', () => {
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
    const passwordHash = await bcrypt.hash('TracePass1!', 10)
    await prisma.user.deleteMany({ where: { email: 'trace-vj@fishinglab.test' } })
    const user = await prisma.user.create({
      data: {
        email: 'trace-vj@fishinglab.test',
        passwordHash,
        displayName: 'Trace',
        role: UserRole.MEMBER,
      },
    })
    userId = user.id
    const login = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'TracePass1!' }),
    })
    token = ((await login.json()) as { accessToken: string }).accessToken
  })

  afterAll(async () => {
    await app.close()
  })

  it('allows multiple VideoJobs per Script with distinct output paths', async () => {
    const script = await prisma.script.create({
      data: { userId, title: '3 sai lầm khi câu cá đêm', estimatedDuration: 30 },
    })
    const first = await prisma.videoJob.create({
      data: {
        userId,
        scriptId: script.id,
        renderKind: VideoJobRenderKind.SCRIPT_IMAGES,
        status: 'PREVIEW_READY',
      },
    })
    const second = await prisma.videoJob.create({
      data: {
        userId,
        scriptId: script.id,
        renderKind: VideoJobRenderKind.SCRIPT_IMAGES,
        status: 'FAILED',
      },
    })
    expect(first.scriptId).toBe(script.id)
    expect(second.scriptId).toBe(script.id)
    expect(second.id).not.toBe(first.id)
    expect(jobOutputFile(userId, first.id)).not.toBe(jobOutputFile(userId, second.id))
  })

  it('filters jobs by scriptId in list API', async () => {
    const script = await prisma.script.create({
      data: { userId, title: 'List filter', estimatedDuration: 20 },
    })
    await prisma.videoJob.create({
      data: { userId, scriptId: script.id, renderKind: VideoJobRenderKind.SCRIPT_IMAGES, status: 'FAILED' },
    })
    await prisma.videoJob.create({
      data: { userId, scriptId: null, renderKind: VideoJobRenderKind.SINGLE_FOOTAGE, status: 'FAILED' },
    })
    const res = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs?scriptId=${script.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(res.ok).toBe(true)
    const page = await res.json()
    expect(page.data.every((j: { scriptId: string | null }) => j.scriptId === script.id)).toBe(true)
  })
})