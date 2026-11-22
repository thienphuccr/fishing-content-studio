import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'
import { FAKE_TTS_NARRATION, FAKE_TTS_WORDS } from '../src/modules/tts/fake-tts.adapter'
import { jobOutputFile, jobSubtitlesFile, jobVoiceFile } from '../src/modules/video-jobs/storage-paths'
import { VideoJobsService } from '../src/modules/video-jobs/video-jobs.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'VideoStep1Pass1!'
const USER_A = 'video-step1-a@fishinglab.test'
const USER_B = 'video-step1-b@fishinglab.test'

describe('Video jobs', () => {
  let app: INestApplication
  let prisma: PrismaService
  let jobs: VideoJobsService
  let ffmpeg: FfmpegRunner
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let userIdB: string
  let storageDir: string
  let hasFfmpeg = false

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-video-'))
    process.env.VIDEO_WORKER = '0'
    process.env.TTS_PROVIDER = 'fake'
    process.env.STORAGE_ROOT = storageDir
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
        data: { email: USER_A, passwordHash, displayName: 'Video A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: 'Video B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    userIdB = b.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
    hasFfmpeg = await ffmpegPresent(ffmpeg)
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
  })

  it('returns 202 quickly without rendering and isolates jobs by JWT owner', async () => {
    const invalid = await postClip(tokenA, Buffer.from('not-a-real-video'), 'clip.mp4')
    expect(invalid.status).toBe(400)

    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra upload clip trực tiếp.')
    }
    const clipPath = path.join(storageDir, 'direct-upload.mp4')
    await writeColorClip(clipPath, '1')
    const bytes = await readFile(clipPath)
    const started = Date.now()
    const created = await postClip(tokenA, bytes, 'fishing.mp4')
    expect(Date.now() - started).toBeLessThan(5000)
    expect(created.status).toBe(202)
    const job = created.body as { id: string; status: string; userId: string }
    expect(job.status).toBe(VideoJobStatus.QUEUED)
    expect(job.userId).toBe(userIdA)

    const listedA = await json('GET', '/video-jobs', tokenA)
    expect(listedA.data.some((row: { id: string }) => row.id === job.id)).toBe(true)

    const listedB = await json('GET', '/video-jobs', tokenB)
    expect(listedB.data.some((row: { id: string }) => row.id === job.id)).toBe(false)

    const other = await raw('GET', `/video-jobs/${job.id}`, tokenB)
    expect(other.status).toBe(404)

    const otherOutput = await raw('GET', `/video-jobs/${job.id}/output`, tokenB)
    expect(otherOutput.status).toBe(404)

    const anon = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs`)
    expect(anon.status).toBe(401)
  })

  it('does not claim the same queued job twice', async () => {
    await drainActive()
    const footage = await prisma.footageAsset.create({
      data: { userId: userIdA, originalName: 'dup.mp4', storedName: 'source.mp4' },
    })
    const job = await prisma.videoJob.create({
      data: { userId: userIdA, footageAssetId: footage.id, status: VideoJobStatus.QUEUED },
    })
    const [first, second] = await Promise.all([jobs.claimNext(), jobs.claimNext()])
    const claimed = [first?.id, second?.id].filter(Boolean)
    expect(claimed).toEqual([job.id])
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
    expect(stored.status).toBe(VideoJobStatus.RENDERING)
    expect(stored.attempts).toBe(1)
  })

  it('requeues interrupted RENDERING jobs after worker restart', async () => {
    const footage = await prisma.footageAsset.create({
      data: { userId: userIdA, originalName: 'restart.mp4', storedName: 'source.mp4' },
    })
    const job = await prisma.videoJob.create({
      data: {
        userId: userIdA,
        footageAssetId: footage.id,
        status: VideoJobStatus.RENDERING,
        workerId: 'dead-worker',
        claimedAt: new Date(),
        startedAt: new Date(),
      },
    })
    await jobs.recoverInterrupted()
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
    expect(stored.status).toBe(VideoJobStatus.QUEUED)
    expect(stored.workerId).toBeNull()
    expect(stored.lastError).toContain('gián đoạn')
  })

  it('marks the job FAILED when FFmpeg is missing', async () => {
    await drainActive()
    await prisma.videoJob.updateMany({
      where: { status: { in: [VideoJobStatus.QUEUED, VideoJobStatus.SYNTHESIZING, VideoJobStatus.RENDERING] } },
      data: { status: VideoJobStatus.FAILED, lastError: 'global drain for isolated claim' },
    })
    const previous = process.env.FFMPEG_PATH
    process.env.FFMPEG_PATH = path.join(storageDir, 'ffmpeg-missing.exe')
    try {
      const footage = await prisma.footageAsset.create({
        data: { userId: userIdA, originalName: 'fail.mp4', storedName: 'source.mp4' },
      })
      const job = await prisma.videoJob.create({
        data: { userId: userIdA, footageAssetId: footage.id, status: VideoJobStatus.QUEUED },
      })
      const claimed = await jobs.claimNext()
      expect(claimed?.id).toBe(job.id)
      await jobs.renderClaimed(job.id)
      const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
      expect(stored.status).toBe(VideoJobStatus.FAILED)
      expect(stored.lastError.length).toBeGreaterThan(0)
    } finally {
      if (previous === undefined) delete process.env.FFMPEG_PATH
      else process.env.FFMPEG_PATH = previous
    }
  })

  it('marks the job FAILED when FFmpeg times out', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra timeout render.')
    }
    await drainActive()
    const clip = path.join(storageDir, 'timeout-source.mp4')
    await writeColorClip(clip, '2')
    const previousTimeout = process.env.VIDEO_FFMPEG_TIMEOUT_MS
    process.env.VIDEO_FFMPEG_TIMEOUT_MS = '80'
    try {
      const job = await jobs.create(
        userIdA,
        { originalname: 'timeout.mp4', path: clip, size: 1 },
        'Timeout overlay',
      )
      const claimed = await jobs.claimNext()
      expect(claimed?.id).toBe(job.id)
      await jobs.renderClaimed(job.id)
      const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
      expect(stored.status).toBe(VideoJobStatus.FAILED)
      expect(stored.lastError.toLowerCase()).toContain('thời gian')
    } finally {
      if (previousTimeout === undefined) delete process.env.VIDEO_FFMPEG_TIMEOUT_MS
      else process.env.VIDEO_FFMPEG_TIMEOUT_MS = previousTimeout
    }
  })

  it('renders 1080x1920 H.264 yuv420p, serves Range, and hides output from other users', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể xác nhận codec/độ phân giải.')
    }
    await drainActive()
    const clip = path.join(storageDir, 'source-color.mp4')
    await writeColorClip(clip, '1')
    const job = await jobs.create(userIdA, { originalname: 'fishing-fixture.mp4', path: clip, size: 1 }, 'Pipeline OK')
    const claimed = await jobs.claimNext()
    expect(claimed?.id).toBe(job.id)
    await jobs.renderClaimed(job.id)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
    expect(stored.status).toBe(VideoJobStatus.PREVIEW_READY)

    const output = jobOutputFile(userIdA, job.id)
    const probe = await ffmpeg.probe(output)
    expect(probe.width).toBe(1080)
    expect(probe.height).toBe(1920)
    expect(probe.codec).toBe('h264')
    expect(probe.pixFmt).toBe('yuv420p')

    const ranged = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs/${job.id}/output`, {
      headers: { Authorization: `Bearer ${tokenA}`, Range: 'bytes=0-1023' },
    })
    expect(ranged.status).toBe(206)
    expect(ranged.headers.get('content-type')).toBe('video/mp4')
    expect(ranged.headers.get('accept-ranges')).toBe('bytes')
    expect(ranged.headers.get('content-range')).toMatch(/^bytes 0-1023\//)
    const chunk = Buffer.from(await ranged.arrayBuffer())
    expect(chunk.byteLength).toBe(1024)

    const full = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs/${job.id}/output`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(full.status).toBe(200)
    expect(full.headers.get('accept-ranges')).toBe('bytes')

    const stolen = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs/${job.id}/output`, {
      headers: { Authorization: `Bearer ${tokenB}`, Range: 'bytes=0-1023' },
    })
    expect(stolen.status).toBe(404)
  })

  it('claims narration jobs as SYNTHESIZING and recovers interrupted synthesizing work', async () => {
    await drainActive()
    const footage = await prisma.footageAsset.create({
      data: { userId: userIdA, originalName: 'voice.mp4', storedName: 'source.mp4' },
    })
    const queued = await prisma.videoJob.create({
      data: {
        userId: userIdA,
        footageAssetId: footage.id,
        status: VideoJobStatus.QUEUED,
        narration: FAKE_TTS_NARRATION,
        voiceName: 'vi-VN-HoaiMyNeural',
      },
    })
    const claimed = await jobs.claimNext()
    expect(claimed?.id).toBe(queued.id)
    expect(claimed?.status).toBe(VideoJobStatus.SYNTHESIZING)

    const interrupted = await prisma.videoJob.create({
      data: {
        userId: userIdA,
        footageAssetId: footage.id,
        status: VideoJobStatus.SYNTHESIZING,
        narration: FAKE_TTS_NARRATION,
        workerId: 'dead-worker',
        claimedAt: new Date(),
        startedAt: new Date(),
      },
    })
    await jobs.recoverInterrupted()
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: interrupted.id } })
    expect(stored.status).toBe(VideoJobStatus.QUEUED)
    expect(stored.workerId).toBeNull()
  })

  it('fails a narration job when Azure keys are missing', async () => {
    await drainActive()
    const previousProvider = process.env.TTS_PROVIDER
    const previousKey = process.env.AZURE_SPEECH_KEY
    const previousRegion = process.env.AZURE_SPEECH_REGION
    process.env.TTS_PROVIDER = 'azure'
    delete process.env.AZURE_SPEECH_KEY
    delete process.env.AZURE_SPEECH_REGION
    try {
      const footage = await prisma.footageAsset.create({
        data: { userId: userIdA, originalName: 'azure-missing.mp4', storedName: 'source.mp4' },
      })
      const job = await prisma.videoJob.create({
        data: {
          userId: userIdA,
          footageAssetId: footage.id,
          status: VideoJobStatus.SYNTHESIZING,
          narration: FAKE_TTS_NARRATION,
        },
      })
      await jobs.processClaimed(job.id)
      const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
      expect(stored.status).toBe(VideoJobStatus.FAILED)
      expect(stored.lastError).toMatch(/AZURE_SPEECH/i)
      expect(stored.lastError).toMatch(/Không gọi Azure Speech/)
      expect(existsSync(jobVoiceFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobSubtitlesFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobOutputFile(userIdA, job.id))).toBe(false)
    } finally {
      process.env.TTS_PROVIDER = previousProvider || 'fake'
      if (previousKey === undefined) delete process.env.AZURE_SPEECH_KEY
      else process.env.AZURE_SPEECH_KEY = previousKey
      if (previousRegion === undefined) delete process.env.AZURE_SPEECH_REGION
      else process.env.AZURE_SPEECH_REGION = previousRegion
    }
  })

  it('fails Fake TTS timeout and auth errors without calling Azure', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra TTS timeout.')
    }
    await drainActive()
    const clip = path.join(storageDir, 'tts-fail.mp4')
    await writeColorClip(clip, '1')
    process.env.FAKE_TTS_FAIL = 'timeout'
    try {
      const job = await queueNarration(clip, 'tts-timeout.mp4')
      await jobs.processClaimed(job.id)
      const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
      expect(stored.status).toBe(VideoJobStatus.FAILED)
      expect(stored.lastError.toLowerCase()).toMatch(/thời gian/)
      expect(existsSync(jobVoiceFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobSubtitlesFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobOutputFile(userIdA, job.id))).toBe(false)
    } finally {
      delete process.env.FAKE_TTS_FAIL
    }

    await drainActive()
    const clipAuth = path.join(storageDir, 'tts-auth.mp4')
    await writeColorClip(clipAuth, '1')
    process.env.FAKE_TTS_FAIL = 'auth'
    try {
      const job = await queueNarration(clipAuth, 'tts-auth.mp4')
      await jobs.processClaimed(job.id)
      const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
      expect(stored.status).toBe(VideoJobStatus.FAILED)
      expect(stored.lastError).toMatch(/401|Unauthorized|key/i)
      expect(existsSync(jobVoiceFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobSubtitlesFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobOutputFile(userIdA, job.id))).toBe(false)
    } finally {
      delete process.env.FAKE_TTS_FAIL
    }
  })

  it('removes voice, subtitles, and partial output when narration FFmpeg times out', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra cleanup khi FAILED.')
    }
    await drainActive()
    const clip = path.join(storageDir, 'tts-cleanup.mp4')
    await writeColorClip(clip, '1')
    const previousTimeout = process.env.VIDEO_FFMPEG_TIMEOUT_MS
    process.env.VIDEO_FFMPEG_TIMEOUT_MS = '80'
    try {
      const job = await queueNarration(clip, 'tts-cleanup.mp4')
      await jobs.processClaimed(job.id)
      const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
      expect(stored.status).toBe(VideoJobStatus.FAILED)
      expect(stored.lastError.toLowerCase()).toMatch(/thời gian/)
      expect(existsSync(jobVoiceFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobSubtitlesFile(userIdA, job.id))).toBe(false)
      expect(existsSync(jobOutputFile(userIdA, job.id))).toBe(false)
    } finally {
      if (previousTimeout === undefined) delete process.env.VIDEO_FFMPEG_TIMEOUT_MS
      else process.env.VIDEO_FFMPEG_TIMEOUT_MS = previousTimeout
    }
  })

  it('renders narration with Fake TTS, Vietnamese subtitles, AAC, and 1080x1920', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể xác nhận video có giọng và phụ đề.')
    }
    await drainActive()
    const clip = path.join(storageDir, 'narration-short.mp4')
    await writeColorClip(clip, '1')
    const bytes = await readFile(clip)
    const started = Date.now()
    const posted = await postClip(tokenA, bytes, 'narration.mp4', FAKE_TTS_NARRATION)
    expect(Date.now() - started).toBeLessThan(5000)
    expect(posted.status).toBe(202)
    const postedJob = posted.body as {
      id: string
      status: string
      narration: string
      voiceName: string
      audioDurationMs: number
    }
    expect(postedJob.status).toBe(VideoJobStatus.QUEUED)
    expect(postedJob.narration).toBe(FAKE_TTS_NARRATION)
    expect(postedJob.voiceName).toBe('vi-VN-HoaiMyNeural')
    expect(postedJob.audioDurationMs).toBe(0)
    const other = await raw('GET', `/video-jobs/${postedJob.id}`, tokenB)
    expect(other.status).toBe(404)
    await drainActive()

    const job = await queueNarration(clip, 'narration-render.mp4')
    await jobs.processClaimed(job.id)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
    expect(stored.status).toBe(VideoJobStatus.PREVIEW_READY)
    expect(stored.audioDurationMs).toBeGreaterThan(0)
    expect(stored.narration).toContain('mực')

    expect(existsSync(jobVoiceFile(userIdA, job.id))).toBe(true)
    expect(existsSync(jobSubtitlesFile(userIdA, job.id))).toBe(true)
    expect(existsSync(jobOutputFile(userIdA, job.id))).toBe(true)
    const ass = await readFile(jobSubtitlesFile(userIdA, job.id), 'utf8')
    expect(ass).toContain('Câu')
    expect(ass).toContain('mực')
    expect(ass).toContain('đêm')
    expect(ass).toContain('bờ.')
    expect(ass).toContain(formatAssStart(FAKE_TTS_WORDS[0].offsetMs))
    const last = FAKE_TTS_WORDS[FAKE_TTS_WORDS.length - 1]
    expect(ass).toContain(formatAssStart(last.offsetMs + last.durationMs))
    expect(ass.split('\\N').length - 1).toBeLessThanOrEqual(2)

    const output = jobOutputFile(userIdA, job.id)
    const probe = await ffmpeg.probe(output)
    expect(probe.width).toBe(1080)
    expect(probe.height).toBe(1920)
    expect(probe.codec).toBe('h264')
    expect(probe.pixFmt).toBe('yuv420p')
    const audio = await ffmpeg.probeAudio(output)
    expect(audio.codec).toBe('aac')
    expect(probe.durationMs).toBeGreaterThan(1200)
    expect(probe.durationMs).toBeLessThan(2500)
  })

  it('loops short footage and trims long footage to the Fake TTS duration', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra loop/trim footage.')
    }
    await drainActive()
    const longClip = path.join(storageDir, 'narration-long.mp4')
    await writeColorClip(longClip, '4')
    const job = await queueNarration(longClip, 'long-footage.mp4')
    await jobs.processClaimed(job.id)
    const stored = await prisma.videoJob.findUniqueOrThrow({ where: { id: job.id } })
    expect(stored.status).toBe(VideoJobStatus.PREVIEW_READY)
    const probe = await ffmpeg.probe(jobOutputFile(userIdA, job.id))
    expect(probe.width).toBe(1080)
    expect(probe.height).toBe(1920)
    expect(probe.durationMs).toBeLessThan(2500)
    expect(probe.durationMs).toBeGreaterThan(1200)
  })

  async function queueNarration(clipPath: string, originalName: string) {
    const job = await jobs.create(
      userIdA,
      { originalname: originalName, path: clipPath, size: 1 },
      'overlay',
      undefined,
      FAKE_TTS_NARRATION,
    )
    return prisma.videoJob.update({
      where: { id: job.id },
      data: {
        status: VideoJobStatus.SYNTHESIZING,
        workerId: 'test-worker',
        claimedAt: new Date(),
        startedAt: new Date(),
      },
    })
  }

  async function drainActive() {
    await prisma.videoJob.updateMany({
      where: {
        userId: { in: [userIdA, userIdB] },
        status: { in: [VideoJobStatus.QUEUED, VideoJobStatus.SYNTHESIZING, VideoJobStatus.RENDERING] },
      },
      data: { status: VideoJobStatus.FAILED, lastError: 'cleaned for isolated test' },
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
      headers: { Authorization: `Bearer ${token}` },
    })
  }

  async function json(method: string, pathName: string, token: string) {
    const response = await raw(method, pathName, token)
    const payload = await response.json()
    if (!response.ok) throw new Error(`${method} ${pathName} -> ${response.status} ${JSON.stringify(payload)}`)
    return payload
  }

  async function postClip(token: string, bytes: Buffer, filename: string, narration?: string) {
    const form = new FormData()
    form.append('clip', new Blob([bytes], { type: 'video/mp4' }), filename)
    form.append('overlayText', 'Fishing Content Studio')
    if (narration) form.append('narration', narration)
    form.append('voiceName', 'vi-VN-HoaiMyNeural')
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    return { status: response.status, body: await response.json() }
  }
})

function formatAssStart(ms: number) {
  const safe = Math.max(0, Math.round(ms))
  const hours = Math.floor(safe / 3_600_000)
  const minutes = Math.floor((safe % 3_600_000) / 60_000)
  const seconds = Math.floor((safe % 60_000) / 1000)
  const centis = Math.floor((safe % 1000) / 10)
  const pad = (value: number, size = 2) => String(value).padStart(size, '0')
  return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(centis)}`
}

async function ffmpegPresent(runner: FfmpegRunner) {
  try {
    await runner.assertAvailable()
    return true
  } catch {
    return false
  }
}

function writeColorClip(filePath: string, seconds: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || 'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        `color=c=blue:s=1280x720:d=${seconds}`,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        filePath,
      ],
      { windowsHide: true },
    )
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`Không tạo được clip fixture (ffmpeg ${code}).`))
    })
  })
}
