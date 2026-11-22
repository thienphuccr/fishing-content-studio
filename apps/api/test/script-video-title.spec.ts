import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { generatedImageFile } from '../src/modules/video-jobs/storage-paths'
import { VideoJobsService } from '../src/modules/video-jobs/video-jobs.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step5715TitlePass!'
const USER_A = 'step5715-a@fishinglab.test'

describe('Video naming from Idea/Script (5.7.15)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let jobs: VideoJobsService
  let baseUrl: string
  let tokenA: string
  let userIdA: string

  beforeAll(async () => {
    process.env.LLM_PROVIDER = 'fake'
    process.env.VIDEO_WORKER = '0'
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    jobs = app.get(VideoJobsService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: USER_A } })
    const a = await prisma.user.create({
      data: { email: USER_A, passwordHash, displayName: '5715 A', role: UserRole.MEMBER },
    })
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
  }, 30_000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER_A } })
    await app.close()
  })

  it('snapshots idea title on render and keeps it when idea is renamed', async () => {
    const idea = await prisma.idea.create({
      data: {
        userId: userIdA,
        title: 'Câu khuya cửa sông',
        category: IdeaCategory.FISHING_TIPS,
      },
    })
    const script = await seedScriptWithImages(userIdA, 'TikTok: nội bộ', idea.id)
    const job1 = await jobs.createFromScript(userIdA, script.id)
    expect(job1.videoTitle).toBe('Câu khuya cửa sông')

    await prisma.videoJob.update({
      where: { id: job1.id },
      data: { status: VideoJobStatus.PREVIEW_READY },
    })
    await prisma.idea.update({ where: { id: idea.id }, data: { title: 'Tên chủ đề đã đổi' } })
    const job2 = await jobs.createFromScript(userIdA, script.id)
    expect(job2.videoTitle).toBe('Tên chủ đề đã đổi')

    const stored1 = await prisma.videoJob.findUniqueOrThrow({ where: { id: job1.id } })
    expect(stored1.videoTitle).toBe('Câu khuya cửa sông')

    const noIdea = await seedScriptWithImages(userIdA, 'Chỉ có tên kịch bản', null)
    const legacyJob = await jobs.createFromScript(userIdA, noIdea.id)
    expect(legacyJob.videoTitle).toBe('Chỉ có tên kịch bản')

    const draft = await json('POST', '/scripts/generate-draft', tokenA, { topic: 'câu cá ven hồ' })
    expect(draft).not.toHaveProperty('aiVideoTitle')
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
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json()
    if (!response.ok) throw new Error(JSON.stringify(data))
    return data
  }

  async function seedScriptWithImages(userId: string, title: string, ideaId: string | null) {
    const script = await prisma.script.create({
      data: {
        userId,
        title,
        ideaId,
        scenes: {
          create: [
            {
              sceneOrder: 1,
              duration: 3,
              narration: 'Câu cá ven hồ.',
              visualDescription: 'Bờ hồ',
            },
          ],
        },
      },
      include: { scenes: true },
    })
    const scene = script.scenes[0]!
    const assetId = randomUUID()
    const storedName = 'image.png'
    const filePath = generatedImageFile(userId, assetId, storedName)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, createFakePng(1080, 1920, scene.id))
    const image = await prisma.generatedImageAsset.create({
      data: {
        id: assetId,
        userId,
        scriptId: script.id,
        storedName,
        width: 1080,
        height: 1920,
        prompt: scene.visualDescription,
      },
    })
    await prisma.scriptScene.update({
      where: { id: scene.id },
      data: { generatedImageAssetId: image.id },
    })
    return script
  }
})