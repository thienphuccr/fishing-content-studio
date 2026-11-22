import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { buildScriptImagesMuxVideoFilter } from '../src/media/script-images-mux'
import { PrismaService } from '../src/database/prisma.service'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'
import { generatedImageFile, jobOutputFile } from '../src/modules/video-jobs/storage-paths'
import { VideoJobsService } from '../src/modules/video-jobs/video-jobs.service'
import { randomUUID } from 'node:crypto'
import { createFakePng } from '../src/modules/image-generation/png-writer'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step584Subtitles!'
const USER = 'step584-subtitles@test.fishinglab'

describe('SCRIPT_IMAGES subtitle toggle (5.8.4)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let jobs: VideoJobsService
  let ffmpeg: FfmpegRunner
  let baseUrl: string
  let token: string
  let userId: string
  let storageDir: string
  let hasFfmpeg = false

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-sub-toggle-'))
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
    await prisma.user.deleteMany({ where: { email: USER } })
    const user = await prisma.user.create({
      data: { email: USER, passwordHash, displayName: '584', role: UserRole.MEMBER },
    })
    userId = user.id
    token = (await login()).accessToken
    hasFfmpeg = await ffmpegPresent(ffmpeg)
  }, 30_000)

  afterAll(async () => {
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
  })

  it('defaults showSubtitles to false on new script render jobs', async () => {
    const script = await seedScript()
    const job = await postRender(script.id, {})
    expect(job.showSubtitles).toBe(false)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
    expect(stored.showSubtitles).toBe(false)
  })

  it('persists showSubtitles=true when requested', async () => {
    const script = await seedScript()
    const job = await postRender(script.id, { showSubtitles: true })
    expect(job.showSubtitles).toBe(true)
  })

  it('persists showSubtitles=false when requested', async () => {
    const script = await seedScript()
    const job = await postRender(script.id, { showSubtitles: false })
    expect(job.showSubtitles).toBe(false)
  })

  it('mux filter burns ASS only when enabled', () => {
    const on = buildScriptImagesMuxVideoFilter(true, "subtitles='ass.ass'")
    const off = buildScriptImagesMuxVideoFilter(false, "subtitles='ass.ass'")
    expect(on).toContain('subtitles=')
    expect(off).toBe('format=yuv420p')
    expect(off).not.toContain('subtitles')
  })

  it('renders with AAC and without libass when showSubtitles is false', async () => {
    if (!hasFfmpeg) return
    await drainActive()
    const script = await seedScript()
    const queued = await jobs.createFromScript(userId, script.id, { showSubtitles: false })
    await jobs.claimNext()
    await jobs.processClaimed(queued.id)
    await jobs.processClaimed(queued.id)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: queued.id } })
    expect(stored.status).toBe(VideoJobStatus.PREVIEW_READY)
    expect(stored.showSubtitles).toBe(false)
    const output = jobOutputFile(userId, queued.id)
    const audio = await ffmpeg.probeAudio(output)
    expect(audio.codec).toBe('aac')
  })

  async function seedScript() {
    const script = await prisma.script.create({
      data: {
        userId,
        title: 'Sub toggle',
        scenes: {
          create: [
            {
              sceneOrder: 1,
              duration: 2,
              narration: 'Thử bỏ phụ đề.',
              visualDescription: 'Cảnh thử',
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
    await import('node:fs/promises').then((fs) => fs.mkdir(path.dirname(filePath), { recursive: true }))
    await import('node:fs/promises').then((fs) =>
      fs.writeFile(filePath, createFakePng(1080, 1920, scene.id)),
    )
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

  async function drainActive() {
    await prisma.videoJob.updateMany({
      where: {
        userId,
        status: { in: [VideoJobStatus.QUEUED, VideoJobStatus.SYNTHESIZING, VideoJobStatus.RENDERING] },
      },
      data: { status: VideoJobStatus.FAILED, lastError: 'cleaned for test' },
    })
  }

  async function login() {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: USER, password: PASSWORD }),
    })
    expect(response.ok).toBe(true)
    return response.json() as Promise<{ accessToken: string }>
  }

  async function postRender(scriptId: string, body: Record<string, unknown>) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${scriptId}/render-video`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const payload = await response.json()
    if (!response.ok) throw new Error(JSON.stringify(payload))
    return payload as { id: string; showSubtitles: boolean }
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