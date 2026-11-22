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
import { generatedImageFile } from '../src/modules/video-jobs/storage-paths'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step51ImagePass1!'
const USER_A = 'step51-a@fishinglab.test'
const USER_B = 'step51-b@fishinglab.test'
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

describe('ScriptScene fake image (5.1)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let storageDir: string
  const previousStorage = process.env.STORAGE_ROOT
  const previousImageProvider = process.env.IMAGE_PROVIDER
  const previousLlm = process.env.LLM_PROVIDER

  beforeAll(async () => {
    storageDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-img-'))
    process.env.STORAGE_ROOT = storageDir
    process.env.IMAGE_PROVIDER = 'fake'
    process.env.LLM_PROVIDER = 'fake'

    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a, b] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: '51 A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: '51 B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await app.close()
    await rm(storageDir, { recursive: true, force: true })
    if (previousStorage === undefined) delete process.env.STORAGE_ROOT
    else process.env.STORAGE_ROOT = previousStorage
    if (previousImageProvider === undefined) delete process.env.IMAGE_PROVIDER
    else process.env.IMAGE_PROVIDER = previousImageProvider
    if (previousLlm === undefined) delete process.env.LLM_PROVIDER
    else process.env.LLM_PROVIDER = previousLlm
  })

  it('generates a valid PNG, links scene, and serves preview', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Ảnh fake 5.1',
      scenes: [
        {
          sceneOrder: 1,
          duration: 5,
          narration: 'Thử mồi tôm đêm.',
          visualDescription: 'Bờ đêm, đèn pin soi mặt nước.',
        },
      ],
    })
    const sceneId = script.scenes[0].id as string

    const scene = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    expect(scene.generatedImageAssetId).toBeTruthy()
    expect(scene.generatedImage?.provider).toBe('fake')
    expect(scene.generatedImage?.width).toBe(1080)
    expect(scene.generatedImage?.previewUrl).toContain(scene.generatedImage.id)

    const detail = await json('GET', `/scripts/${script.id}`, tokenA, undefined)
    expect(detail.scenes[0].generatedImage?.id).toBe(scene.generatedImage.id)

    const filePath = generatedImageFile(userIdA, scene.generatedImage.id, 'image.png')
    const bytes = await fs.readFile(filePath)
    expect(bytes.subarray(0, 8).equals(PNG_MAGIC)).toBe(true)

    const preview = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${scene.generatedImage.previewUrl}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(preview.status).toBe(200)
    expect(preview.headers.get('content-type')).toContain('image/png')
  })

  it('regenerates with a new asset and keeps shared asset when still referenced', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Tạo lại ảnh',
      scenes: [
        { sceneOrder: 1, narration: 'A', visualDescription: 'Một' },
        { sceneOrder: 2, narration: 'B', visualDescription: 'Hai' },
      ],
    })
    const [s1, s2] = script.scenes
    const first = await json('POST', `/scripts/${script.id}/scenes/${s1.id}/generate-image`, tokenA, {})
    const sharedId = first.generatedImage.id as string
    await prisma.scriptScene.update({ where: { id: s2.id }, data: { generatedImageAssetId: sharedId } })

    const second = await json('POST', `/scripts/${script.id}/scenes/${s1.id}/generate-image`, tokenA, {})
    expect(second.generatedImage.id).not.toBe(sharedId)
    expect(second.generatedImage.variant).toBeGreaterThan(first.generatedImage.variant)

    const stillThere = await prisma.generatedImageAsset.findUnique({ where: { id: sharedId } })
    expect(stillThere).not.toBeNull()
    await fs.access(generatedImageFile(userIdA, sharedId, 'image.png'))
  })

  it('lists scene gallery and retains prior images on regenerate', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Gallery list',
      scenes: [{ sceneOrder: 1, narration: 'Lời', visualDescription: 'Hồ.' }],
    })
    const sceneId = script.scenes[0].id as string
    const first = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    const list = await json('GET', `/scripts/${script.id}/scenes/${sceneId}/generated-images`, tokenA)
    expect(list.length).toBeGreaterThanOrEqual(2)
    expect(list.some((row: { id: string }) => row.id === first.generatedImage.id)).toBe(true)
  })

  it('allows regenerate after deleting an unused scene image', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Delete frees slot',
      scenes: [{ sceneOrder: 1, narration: 'Lời', visualDescription: 'Bờ.' }],
    })
    const sceneId = script.scenes[0].id as string
    const first = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    const second = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    const deleteId = first.generatedImage.id as string
    const del = await fetch(
      `${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/scenes/${sceneId}/generated-images/${deleteId}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${tokenA}` } },
    )
    expect(del.status).toBe(200)
    const selected = await prisma.scriptScene.findUnique({ where: { id: sceneId } })
    expect(selected?.generatedImageAssetId).toBe(second.generatedImage.id)
    const ok = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    expect(ok.generatedImage).toBeTruthy()
  })

  it('returns 409 when deleting the image selected for render', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'No delete selected',
      scenes: [{ sceneOrder: 1, narration: 'Lời', visualDescription: 'OK' }],
    })
    const sceneId = script.scenes[0].id as string
    const row = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
    const res = await fetch(
      `${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/scenes/${sceneId}/generated-images/${row.generatedImage.id}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${tokenA}` } },
    )
    expect(res.status).toBe(409)
  })

  it('enforces per-scene image quota', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Quota cảnh',
      scenes: [{ sceneOrder: 1, narration: 'Lời', visualDescription: 'Hồ nhỏ.' }],
    })
    const sceneId = script.scenes[0].id as string
    for (let i = 0; i < 5; i++) {
      const res = await json('POST', `/scripts/${script.id}/scenes/${sceneId}/generate-image`, tokenA, {})
      expect(res.generatedImage.variant).toBe(i)
    }
    const blocked = await fetch(
      `${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/scenes/${sceneId}/generate-image`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
        body: '{}',
      },
    )
    expect(blocked.status).toBe(429)
  })

  it('rejects foreign script/scene and missing prompt fields', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Ownership',
      scenes: [{ sceneOrder: 1, narration: 'Có lời', visualDescription: 'OK' }],
    })
    const sceneId = script.scenes[0].id

    const denied = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${script.id}/scenes/${sceneId}/generate-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    expect(denied.status).toBe(404)

    const empty = await json('POST', '/scripts', tokenA, {
      title: 'Trống',
      scenes: [{ sceneOrder: 1, narration: '', visualDescription: '', screenText: '' }],
    })
    const bad = await fetch(
      `${baseUrl}/${API_GLOBAL_PREFIX}/scripts/${empty.id}/scenes/${empty.scenes[0].id}/generate-image`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' },
        body: '{}',
      },
    )
    expect(bad.status).toBe(400)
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
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    const data = text ? JSON.parse(text) : {}
    if (!response.ok) {
      throw new Error(`${method} ${path} ${response.status}: ${text}`)
    }
    return data
  }
})