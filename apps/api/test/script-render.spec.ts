import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole, VideoJobRenderKind, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { durationDriftToleranceMs } from '../src/modules/video-jobs/script-render'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'
import { generatedImageFile, jobOutputFile } from '../src/modules/video-jobs/storage-paths'
import { VideoJobsService } from '../src/modules/video-jobs/video-jobs.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step52RenderPass1!'
const USER_A = 'step52-a@fishinglab.test'
const USER_B = 'step52-b@fishinglab.test'

describe('Script multi-scene image render (5.2)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let jobs: VideoJobsService
  let ffmpeg: FfmpegRunner
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let storageDir: string
  let hasFfmpeg = false

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-script-render-'))
    process.env.STORAGE_ROOT = storageDir
    process.env.VIDEO_WORKER = '0'
    process.env.IMAGE_PROVIDER = 'fake'
    process.env.TTS_PROVIDER = 'fake'
    process.env.LLM_PROVIDER = 'fake'

    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    jobs = app.get(VideoJobsService)
    ffmpeg = app.get(FfmpegRunner)

    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a, b] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: '52 A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: '52 B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
    hasFfmpeg = await ffmpegPresent(ffmpeg)
  }, 30_000)

  afterAll(async () => {
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
  })

  it('queues a script render job and rejects validation/ownership', async () => {
    const script = await seedScriptWithImages(2, 2)
    const missing = await seedScriptWithImages(2, 2, false)
    const queued = await json('POST', `/scripts/${script.id}/render-video`, tokenA)
    expect(queued.renderKind).toBe(VideoJobRenderKind.SCRIPT_IMAGES)
    expect(queued.scriptId).toBe(script.id)
    expect(queued.footageAssetId).toBeNull()

    const deny = await raw('POST', `/scripts/${script.id}/render-video`, tokenB)
    expect(deny.status).toBe(404)

    const badDuration = await seedScriptWithImages(0, 0, true, 0)
    const dRes = await raw('POST', `/scripts/${badDuration.id}/render-video`, tokenA)
    expect(dRes.status).toBe(400)
    const dBody = await dRes.json()
    expect(JSON.stringify(dBody)).toMatch(/Cảnh 1/)

    const missImg = await raw('POST', `/scripts/${missing.id}/render-video`, tokenA)
    expect(missImg.status).toBe(400)
    const mBody = await missImg.json()
    expect(JSON.stringify(mBody)).toMatch(/chưa có ảnh/)

    const conflict = await raw('POST', `/scripts/${script.id}/render-video`, tokenA)
    expect(conflict.status).toBe(409)
  })

  it('demo 3-scene TikTok pipeline with Vietnamese AAC', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe — không thể nghiệm thu demo 3 cảnh.')
    }
    await drainActive()
    const script = await seedScriptWithImages(2, 2, true, undefined, 3)
    const queued = await jobs.createFromScript(userIdA, script.id)
    await jobs.claimNext()
    await jobs.processClaimed(queued.id)
    await jobs.processClaimed(queued.id)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: queued.id } })
    expect(stored.status).toBe(VideoJobStatus.PREVIEW_READY)
    const output = jobOutputFile(userIdA, queued.id)
    const probe = await ffmpeg.probe(output)
    const audio = await ffmpeg.probeAudio(output)
    expect(probe.codec).toBe('h264')
    expect(probe.pixFmt).toBe('yuv420p')
    expect(probe.width).toBe(1080)
    expect(probe.height).toBe(1920)
    expect(Math.abs((probe.frameRate ?? 0) - 30)).toBeLessThan(0.6)
    expect(audio.codec).toBe('aac')
    expect(probe.durationMs).toBeGreaterThan(5500)
  })

  it('renders ordered scenes to one MP4 with ffprobe checks', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe — không thể nghiệm thu render multi-scene.')
    }
    await drainActive()
    const script = await seedScriptWithImages(2, 3)
    const queued = await jobs.createFromScript(userIdA, script.id)
    const claimed = await jobs.claimNext()
    expect(claimed?.id).toBe(queued.id)
    expect(claimed?.status).toBe(VideoJobStatus.SYNTHESIZING)

    await jobs.processClaimed(queued.id)
    await jobs.processClaimed(queued.id)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: queued.id } })
    expect(stored.status).toBe(VideoJobStatus.PREVIEW_READY)
    expect(stored.renderKind).toBe(VideoJobRenderKind.SCRIPT_IMAGES)

    const output = jobOutputFile(userIdA, queued.id)
    expect(existsSync(output)).toBe(true)
    const probe = await ffmpeg.probe(output)
    expect(probe.width).toBe(1080)
    expect(probe.height).toBe(1920)
    expect(probe.codec).toBe('h264')
    expect(probe.pixFmt).toBe('yuv420p')
    expect(probe.frameRate).not.toBeUndefined()
    expect(Math.abs((probe.frameRate ?? 0) - 30)).toBeLessThan(0.6)
    const audio = await ffmpeg.probeAudio(output)
    expect(audio.codec).toBe('aac')

    const storedMeta = await jobs.get(userIdA, queued.id)
    expect(storedMeta.scriptRenderMeta?.sceneCount).toBe(2)
    const expectedMs = storedMeta.scriptRenderMeta?.totalDurationMs ?? 5000
    const tolerance = durationDriftToleranceMs(2)
    expect(Math.abs(probe.durationMs - expectedMs)).toBeLessThanOrEqual(tolerance)
  })

  async function seedScriptWithImages(
    duration1: number,
    duration2: number,
    withImages = true,
    badDuration?: number,
    extraScenes = 0,
  ) {
    const script = await prisma.script.create({
      data: {
        userId: userIdA,
        title: 'Render 5.2',
        scenes: {
          create: [
            {
              sceneOrder: 1,
              duration: badDuration ?? duration1,
              narration: 'Câu mực đêm ven bờ.',
              visualDescription: 'Bờ đêm',
            },
            ...(duration2 > 0
              ? [
                  {
                    sceneOrder: 2,
                    duration: duration2,
                    narration: 'Thử nhịp chậm với máy câu 3000.',
                    visualDescription: 'Máy câu',
                  },
                ]
              : []),
            ...(extraScenes > 0
              ? [
                  {
                    sceneOrder: 3,
                    duration: 2,
                    narration: 'Gió nhẹ, nhớ thêm đèn pin.',
                    visualDescription: 'Đèn pin',
                  },
                ]
              : []),
          ],
        },
      },
      include: { scenes: { orderBy: { sceneOrder: 'asc' } } },
    })
    if (!withImages) return script
    for (const scene of script.scenes) {
      const assetId = randomUUID()
      const storedName = 'image.png'
      const filePath = generatedImageFile(userIdA, assetId, storedName)
      await import('node:fs/promises').then((fs) => fs.mkdir(path.dirname(filePath), { recursive: true }))
      await import('node:fs/promises').then((fs) =>
        fs.writeFile(filePath, createFakePng(1080, 1920, `${scene.id}-${scene.sceneOrder}`)),
      )
      const image = await prisma.generatedImageAsset.create({
        data: {
          id: assetId,
          userId: userIdA,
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
    }
    return script
  }

  async function drainActive() {
    await prisma.videoJob.updateMany({
      where: {
        userId: userIdA,
        status: { in: [VideoJobStatus.QUEUED, VideoJobStatus.SYNTHESIZING, VideoJobStatus.RENDERING] },
      },
      data: { status: VideoJobStatus.FAILED, lastError: 'cleaned for test' },
    })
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

  async function raw(method: string, pathName: string, token: string) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${pathName}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    })
  }

  async function json(method: string, pathName: string, token: string) {
    const response = await raw(method, pathName, token)
    const payload = await response.json()
    if (!response.ok) throw new Error(`${method} ${pathName} ${response.status} ${JSON.stringify(payload)}`)
    return payload
  }
})

async function ffmpegPresent(runner: FfmpegRunner) {
  try {
    await runner.assertAvailable()
    return true
  } catch {
    return false
  }
}