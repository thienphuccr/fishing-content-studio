import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { jobDir, jobOutputFile } from '../src/modules/video-jobs/storage-paths'
import fs from 'node:fs/promises'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step5716DeletePass!'
const USER_A = 'step5716-a@fishinglab.test'
const USER_B = 'step5716-b@fishinglab.test'

describe('DELETE /video-jobs/:id (5.7.16)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string

  beforeAll(async () => {
    process.env.VIDEO_WORKER = '0'
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const a = await prisma.user.create({
      data: { email: USER_A, passwordHash, displayName: '5716 A', role: UserRole.MEMBER },
    })
    await prisma.user.create({
      data: { email: USER_B, passwordHash, displayName: '5716 B', role: UserRole.MEMBER },
    })
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  }, 30_000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('deletes PREVIEW_READY job, storage, and keeps script/idea/footage', async () => {
    const idea = await prisma.idea.create({
      data: { userId: userIdA, title: 'Chủ đề giữ lại', category: IdeaCategory.FISHING_TIPS },
    })
    const script = await prisma.script.create({
      data: { userId: userIdA, title: 'Kịch bản giữ lại', ideaId: idea.id },
    })
    const footage = await prisma.footageAsset.create({
      data: { userId: userIdA, originalName: 'clip-goc.mp4', storedName: 'stored.mp4' },
    })
    const job = await prisma.videoJob.create({
      data: {
        userId: userIdA,
        scriptId: script.id,
        footageAssetId: footage.id,
        status: VideoJobStatus.PREVIEW_READY,
        videoTitle: 'Chủ đề giữ lại',
      },
    })
    const outDir = jobDir(userIdA, job.id)
    await mkdir(outDir, { recursive: true })
    await writeFile(jobOutputFile(userIdA, job.id), 'fake-mp4-bytes')

    const deleted = await raw('DELETE', `/video-jobs/${job.id}`, tokenA)
    expect(deleted.status).toBe(200)

    expect(await prisma.videoJob.findUnique({ where: { id: job.id } })).toBeNull()
    expect(await prisma.script.findUnique({ where: { id: script.id } })).not.toBeNull()
    expect(await prisma.idea.findUnique({ where: { id: idea.id } })).not.toBeNull()
    expect(await prisma.footageAsset.findUnique({ where: { id: footage.id } })).not.toBeNull()
    expect(existsSync(jobOutputFile(userIdA, job.id))).toBe(false)
  })

  it('deletes FAILED job', async () => {
    const job = await prisma.videoJob.create({
      data: { userId: userIdA, status: VideoJobStatus.FAILED, lastError: 'test fail' },
    })
    const res = await raw('DELETE', `/video-jobs/${job.id}`, tokenA)
    expect(res.status).toBe(200)
    expect(await prisma.videoJob.findUnique({ where: { id: job.id } })).toBeNull()
  })

  it('blocks delete while processing and isolates owners', async () => {
    const queued = await prisma.videoJob.create({
      data: { userId: userIdA, status: VideoJobStatus.QUEUED },
    })
    const blocked = await raw('DELETE', `/video-jobs/${queued.id}`, tokenA)
    expect(blocked.status).toBe(409)
    expect(await prisma.videoJob.findUnique({ where: { id: queued.id } })).not.toBeNull()

    const foreign = await prisma.videoJob.create({
      data: { userId: userIdA, status: VideoJobStatus.PREVIEW_READY },
    })
    const deny = await raw('DELETE', `/video-jobs/${foreign.id}`, tokenB)
    expect(deny.status).toBe(404)
  })

  it('does not report success when storage cleanup fails', async () => {
    const job = await prisma.videoJob.create({
      data: { userId: userIdA, status: VideoJobStatus.PREVIEW_READY },
    })
    await mkdir(jobDir(userIdA, job.id), { recursive: true })
    const spy = vi.spyOn(fs, 'rm').mockRejectedValueOnce(new Error('disk busy'))

    const res = await raw('DELETE', `/video-jobs/${job.id}`, tokenA)
    expect(res.status).toBeGreaterThanOrEqual(500)
    expect(await prisma.videoJob.findUnique({ where: { id: job.id } })).not.toBeNull()
    spy.mockRestore()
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

  async function raw(method: string, path: string, token: string) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    })
  }
})