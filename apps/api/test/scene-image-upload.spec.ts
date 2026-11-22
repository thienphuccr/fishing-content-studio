import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { MAX_SCENE_IMAGE_BYTES } from '../src/modules/image-generation/scene-image-upload'
import { generatedImageFile } from '../src/modules/video-jobs/storage-paths'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'

loadEnv({ path: '../../.env' })

const PASSWORD = 'UploadQaPass1!'
const USER_A = 'upload-qa-a@fishinglab.test'
const USER_B = 'upload-qa-b@fishinglab.test'

describe('Scene image upload & pick asset (5.6.1)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let storageDir: string
  let hasFfmpeg = false
  const prevImage = process.env.IMAGE_PROVIDER

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-upload-qa-'))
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
    const [a, b] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: 'Up A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: 'Up B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
    if (prevImage === undefined) delete process.env.IMAGE_PROVIDER
    else process.env.IMAGE_PROVIDER = prevImage
  })

  it('rejects fake PNG magic bytes with application/octet-stream posing as png', async () => {
    if (!hasFfmpeg) return
    const { script, sceneId } = await seedScene()
    const bogus = new Blob(['not-a-png-file'], { type: 'image/png' })
    const res = await uploadMultipart(script.id, sceneId, tokenA, bogus, 'fake.png')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('uploads valid PNG and sets provider=upload', async () => {
    if (!hasFfmpeg) return
    const { script, sceneId } = await seedScene()
    const png = createFakePng(400, 400, 'upload-qa')
    const res = await uploadMultipart(
      script.id,
      sceneId,
      tokenA,
      new Blob([png], { type: 'image/png' }),
      'scene.png',
    )
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.generatedImage.provider).toBe('upload')
    await fs.access(generatedImageFile(userIdA, body.generatedImage.id, 'image.png'))
  })

  it('lists script assets and re-selects previous after new upload', async () => {
    if (!hasFfmpeg) return
    const { script, sceneId } = await seedScene()
    const png = createFakePng(200, 200, 'v1')
    const first = await uploadMultipart(
      script.id,
      sceneId,
      tokenA,
      new Blob([png], { type: 'image/png' }),
      'a.png',
    )
    expect(first.status).toBe(201)
    const firstBody = await first.json()
    const firstId = firstBody.generatedImage.id as string

    const archivedId = firstId
    const extraId = randomUUID()
    const extraPath = generatedImageFile(userIdA, extraId, 'image.png')
    await fs.mkdir(path.dirname(extraPath), { recursive: true })
    await fs.writeFile(extraPath, png)
    await prisma.generatedImageAsset.create({
      data: {
        id: extraId,
        userId: userIdA,
        scriptId: script.id,
        sceneId,
        storedName: 'image.png',
        width: 1080,
        height: 1920,
        prompt: 'archived',
        provider: 'fake',
        variant: 3,
      },
    })

    const list = await json('GET', `/scripts/${script.id}/scenes/${sceneId}/generated-images`, tokenA)
    expect(list.length).toBeGreaterThanOrEqual(2)

    const patched = await json('PATCH', `/scripts/${script.id}/scenes/${sceneId}`, tokenA, {
      generatedImageAssetId: archivedId,
    })
    expect(patched.generatedImage.id).toBe(archivedId)
    const still = await prisma.generatedImageAsset.findUnique({ where: { id: archivedId } })
    expect(still).not.toBeNull()
  })

  it('denies foreign user upload and foreign asset pick', async () => {
    if (!hasFfmpeg) return
    const { script, sceneId } = await seedScene()
    const denied = await uploadMultipart(
      script.id,
      sceneId,
      tokenB,
      new Blob([createFakePng(32, 32, 'x')], { type: 'image/png' }),
      'x.png',
    )
    expect(denied.status).toBe(404)

    const asset = await prisma.generatedImageAsset.create({
      data: {
        userId: userIdA,
        scriptId: script.id,
        storedName: 'image.png',
        width: 1,
        height: 1,
        prompt: 'other',
      },
    })
    const otherScript = await json('POST', '/scripts', tokenB, {
      title: 'Khác',
      scenes: [{ sceneOrder: 1, narration: 'a', visualDescription: 'b' }],
    })
    const otherSceneId = otherScript.scenes[0].id
    const pick = await raw('PATCH', `/scripts/${otherScript.id}/scenes/${otherSceneId}`, tokenB, {
      generatedImageAssetId: asset.id,
    })
    expect(pick.status).toBe(404)
  })

  it('rejects pick when storage file missing', async () => {
    const { script, sceneId } = await seedScene()
    const asset = await prisma.generatedImageAsset.create({
      data: {
        userId: userIdA,
        scriptId: script.id,
        sceneId,
        storedName: 'image.png',
        width: 1080,
        height: 1920,
        prompt: 'ghost',
      },
    })
    const res = await raw('PATCH', `/scripts/${script.id}/scenes/${sceneId}`, tokenA, {
      generatedImageAssetId: asset.id,
    })
    expect(res.status).toBe(400)
  })

  it('rejects oversize multipart', async () => {
    const { script, sceneId } = await seedScene()
    const huge = new Uint8Array(MAX_SCENE_IMAGE_BYTES + 1024)
    huge[0] = 0x89
    huge[1] = 0x50
    const res = await uploadMultipart(
      script.id,
      sceneId,
      tokenA,
      new Blob([huge], { type: 'image/png' }),
      'big.png',
    )
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  async function seedScene() {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Upload QA',
      scenes: [{ sceneOrder: 1, duration: 3, narration: 'Lời', visualDescription: 'Hồ cá nhỏ.' }],
    })
    return { script, sceneId: script.scenes[0].id as string }
  }

  async function uploadMultipart(scriptId: string, sceneId: string, token: string, blob: Blob, filename: string) {
    const form = new FormData()
    form.append('image', blob, filename)
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${scriptId}/scenes/${sceneId}/upload-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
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

  async function raw(method: string, pathName: string, token: string, body: unknown) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${pathName}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
})