import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { spawn } from 'node:child_process'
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

loadEnv({ path: '../../.env' })

const PASSWORD = 'FootageStep2Pass1!'
const USER_A = 'footage-step2-a@fishinglab.test'
const USER_B = 'footage-step2-b@fishinglab.test'

describe('Footage library step 2', () => {
  let app: INestApplication
  let prisma: PrismaService
  let ffmpeg: FfmpegRunner
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let storageDir: string
  let hasFfmpeg = false

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-footage-'))
    process.env.VIDEO_WORKER = '0'
    process.env.STORAGE_ROOT = storageDir
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    ffmpeg = app.get(FfmpegRunner)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: 'Footage A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: 'Footage B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
    hasFfmpeg = await ffmpegPresent(ffmpeg)
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
  })

  it('rejects invalid uploads and stores ffprobe metadata for a real clip', async () => {
    const bad = await postFootage(tokenA, Buffer.from('not-a-video'), 'clip.mp4')
    expect(bad.status).toBe(400)

    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra upload footage.')
    }
    const clipPath = path.join(storageDir, 'lib.mp4')
    await writeColorClip(clipPath, '1')
    const bytes = await readFile(clipPath)
    const created = await postFootage(tokenA, bytes, '../../../../evil.mp4')
    expect(created.status).toBe(201)
    const row = created.body as {
      id: string
      userId: string
      originalName: string
      storedName: string
      format: string
      sizeBytes: number
      width: number
      height: number
      durationMs: number
    }
    expect(row.userId).toBe(userIdA)
    expect(row.originalName).toBe('evil.mp4')
    expect(row.storedName).toBe('source.mp4')
    expect(row.format).toBe('mp4')
    expect(row.width).toBe(1280)
    expect(row.height).toBe(720)
    expect(row.durationMs).toBeGreaterThan(0)
    expect(row.sizeBytes).toBeGreaterThan(0)
    expect(row.storedName.includes('..')).toBe(false)
  })

  it('isolates footage by JWT owner and paginates', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra ownership footage.')
    }
    const clipPath = path.join(storageDir, 'page.mp4')
    await writeColorClip(clipPath, '1')
    const bytes = await readFile(clipPath)
    const first = await postFootage(tokenA, bytes, 'one.mp4')
    const second = await postFootage(tokenA, bytes, 'two.mp4')
    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    const id = (first.body as { id: string }).id

    const listedB = await json('GET', '/footage', tokenB)
    expect(listedB.data.some((row: { id: string }) => row.id === id)).toBe(false)
    expect((await raw('GET', `/footage/${id}`, tokenB)).status).toBe(404)
    expect((await raw('DELETE', `/footage/${id}`, tokenB)).status).toBe(404)

    const page = await json('GET', '/footage?limit=1&page=1&sort=createdAt&order=desc', tokenA)
    expect(page.data).toHaveLength(1)
    expect(page.pagination.limit).toBe(1)
    expect(page.pagination.total).toBeGreaterThanOrEqual(2)
  })

  it('creates a job from footageId and blocks deleting in-use footage', async () => {
    if (!hasFfmpeg) {
      throw new Error('Thiếu FFmpeg/ffprobe trên PATH — không thể kiểm tra tạo job từ footageId.')
    }
    const clipPath = path.join(storageDir, 'reuse.mp4')
    await writeColorClip(clipPath, '1')
    const bytes = await readFile(clipPath)
    const uploaded = await postFootage(tokenA, bytes, 'reuse.mp4')
    expect(uploaded.status).toBe(201)
    const footageId = (uploaded.body as { id: string }).id

    const stolen = await postJob(tokenB, { footageId })
    expect(stolen.status).toBe(404)

    const started = Date.now()
    const created = await postJob(tokenA, { footageId, overlayText: 'Library job' })
    expect(Date.now() - started).toBeLessThan(3000)
    expect(created.status).toBe(202)
    expect((created.body as { footageAssetId: string }).footageAssetId).toBe(footageId)

    const blocked = await raw('DELETE', `/footage/${footageId}`, tokenA)
    expect(blocked.status).toBe(409)

    const spare = await postFootage(tokenA, bytes, 'spare.mp4')
    const spareId = (spare.body as { id: string }).id
    const removed = await json('DELETE', `/footage/${spareId}`, tokenA)
    expect(removed.ok).toBe(true)
    expect((await raw('GET', `/footage/${spareId}`, tokenA)).status).toBe(404)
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

  async function postFootage(token: string, bytes: Buffer, filename: string) {
    const form = new FormData()
    form.append('clip', new Blob([bytes], { type: 'video/mp4' }), filename)
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/footage`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    return { status: response.status, body: await response.json() }
  }

  async function postJob(token: string, fields: { footageId?: string; overlayText?: string }) {
    const form = new FormData()
    if (fields.footageId) form.append('footageId', fields.footageId)
    if (fields.overlayText) form.append('overlayText', fields.overlayText)
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/video-jobs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    return { status: response.status, body: await response.json() }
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
