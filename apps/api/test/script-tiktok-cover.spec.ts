import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { scriptCoverFile } from '../src/modules/video-jobs/storage-paths'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'

loadEnv({ path: '../../.env' })

const PASSWORD = 'TikTokCoverQa1!'
const USER_A = 'tiktok-cover-a@fishinglab.test'
const USER_B = 'tiktok-cover-b@fishinglab.test'

type ScriptRow = {
  id: string
  status: string
  tiktokCover: {
    width: number
    height: number
    previewUrl: string
  } | null
}

describe('Script TikTok cover', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let storageDir: string
  let hasFfmpeg = false

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-cover-qa-'))
    process.env.STORAGE_ROOT = storageDir
    process.env.IMAGE_PROVIDER = 'fake'
    process.env.LLM_PROVIDER = 'fake'
    process.env.TTS_PROVIDER = 'fake'

    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    try {
      await app.get(FfmpegRunner).assertAvailable()
      hasFfmpeg = true
    } catch {
      hasFfmpeg = false
    }

    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a] = await Promise.all([
      prisma.user.create({ data: { email: USER_A, passwordHash, displayName: 'Cover A', role: UserRole.MEMBER } }),
      prisma.user.create({ data: { email: USER_B, passwordHash, displayName: 'Cover B', role: UserRole.MEMBER } }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
  })

  it('uploads, serves, replaces, deletes cover with ownership checks', async () => {
    if (!hasFfmpeg) return

    const script = (await json('POST', '/scripts', tokenA, {
      title: 'Cover QA',
      scenes: [{ duration: 3, narration: 'x' }],
    })) as ScriptRow

    const draftPng = createFakePng(200, 200, 'd')
    const draftUpload = await uploadCover(
      script.id,
      tokenA,
      new Blob([new Uint8Array(draftPng)], { type: 'image/png' }),
      'draft.png',
    )
    expect(draftUpload.status).toBe(201)
    let detailDraft = (await json('GET', `/scripts/${script.id}`, tokenA)) as ScriptRow
    expect(detailDraft.status).toBe('DRAFT')
    expect(detailDraft.tiktokCover?.width).toBe(1080)

    await json('PATCH', `/scripts/${script.id}`, tokenA, { status: 'REVIEW' })
    const reviewUpload = await uploadCover(
      script.id,
      tokenA,
      new Blob([new Uint8Array(createFakePng(240, 240, 'r'))], { type: 'image/png' }),
      'review.png',
    )
    expect(reviewUpload.status).toBe(201)

    await json('PATCH', `/scripts/${script.id}`, tokenA, { status: 'APPROVED' })

    const bad = await uploadCover(script.id, tokenA, new Blob(['x'], { type: 'image/png' }), 'bad.png')
    expect(bad.status).toBeGreaterThanOrEqual(400)

    const png = createFakePng(360, 640, 'cover')
    const uploaded = await uploadCover(
      script.id,
      tokenA,
      new Blob([new Uint8Array(png)], { type: 'image/png' }),
      'cover.png',
    )
    expect(uploaded.status).toBe(201)
    const uploadBody = (await uploaded.json()) as { tiktokCover: NonNullable<ScriptRow['tiktokCover']> }
    expect(uploadBody.tiktokCover.width).toBe(1080)
    expect(uploadBody.tiktokCover.height).toBe(1920)

    const stored = await fs.stat(scriptCoverFile(userIdA, script.id, 'cover.png'))
    expect(stored.size).toBeGreaterThan(100)

    const detail = (await json('GET', `/scripts/${script.id}`, tokenA)) as ScriptRow
    expect(detail.tiktokCover?.width).toBe(1080)

    const fileRes = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/tiktok-cover/file`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(fileRes.status).toBe(200)
    expect(fileRes.headers.get('content-type')).toContain('image/png')

    const foreignFile = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/tiktok-cover/file`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(foreignFile.status).toBe(404)

    const replace = await uploadCover(
      script.id,
      tokenA,
      new Blob([new Uint8Array(png)], { type: 'image/png' }),
      'cover2.png',
    )
    expect(replace.status).toBe(201)

    const noConfirm = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/tiktok-cover`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: false }),
    })
    expect(noConfirm.status).toBeGreaterThanOrEqual(400)

    await json('DELETE', `/scripts/${script.id}/tiktok-cover`, tokenA, { confirm: true })

    const after = (await json('GET', `/scripts/${script.id}`, tokenA)) as ScriptRow
    expect(after.tiktokCover).toBeNull()

    await expect(fs.stat(scriptCoverFile(userIdA, script.id, 'cover.png'))).rejects.toThrow()
  })

  it('rejects cover upload when script is ARCHIVED', async () => {
    if (!hasFfmpeg) return

    const script = (await json('POST', '/scripts', tokenA, {
      title: 'Cover archived',
      scenes: [{ duration: 2, narration: 'a' }],
    })) as ScriptRow
    await json('PATCH', `/scripts/${script.id}`, tokenA, { status: 'ARCHIVED' })

    const res = await uploadCover(
      script.id,
      tokenA,
      new Blob([new Uint8Array(createFakePng(100, 100, 'x'))], { type: 'image/png' }),
      'x.png',
    )
    expect(res.status).toBe(400)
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

  async function json(method: string, pathName: string, token: string, body?: unknown) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${pathName}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    const data = text ? JSON.parse(text) : {}
    if (!response.ok) throw new Error(`${method} ${pathName} ${response.status}: ${text}`)
    return data
  }

  function uploadCover(scriptId: string, token: string, blob: Blob, filename: string) {
    const form = new FormData()
    form.append('image', blob, filename)
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${scriptId}/tiktok-cover`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
  }
})