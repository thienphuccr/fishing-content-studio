import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole, VideoJobStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'
import { footageDir } from '../src/modules/video-jobs/storage-paths'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step4bFootagePass1!'
const USER_A = 'step4b-a@fishinglab.test'
const USER_B = 'step4b-b@fishinglab.test'

describe('ScriptScene footage (4B)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let userIdB: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a, b] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: '4B A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: '4B B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    userIdB = b.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('assigns, reassigns, clears footage and shares one clip across scenes', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: '4B gán clip',
      scenes: [{ narration: 'Cảnh 1', duration: 3 }, { narration: 'Cảnh 2', duration: 4 }],
    })
    const footage = await seedFootage(userIdA)
  const scene1 = script.scenes![0]
  const scene2 = script.scenes![1]

    const assigned = await json('PATCH', `/scripts/${script.id}/scenes/${scene1.id}`, tokenA, {
      footageAssetId: footage.id,
    })
    expect(assigned.footageAssetId).toBe(footage.id)
    expect(assigned.footage?.id).toBe(footage.id)
    expect(assigned.footage?.originalName).toBe('clip-a.mp4')

    const detail = await json('GET', `/scripts/${script.id}`, tokenA)
    expect(detail.scenes?.[0]?.footage?.id).toBe(footage.id)

    await json('PATCH', `/scripts/${script.id}/scenes/${scene2.id}`, tokenA, { footageAssetId: footage.id })
    const shared = await json('GET', `/scripts/${script.id}`, tokenA)
    expect(shared.scenes?.every((s: { footageAssetId: string | null }) => s.footageAssetId === footage.id)).toBe(true)

    const cleared = await json('PATCH', `/scripts/${script.id}/scenes/${scene1.id}`, tokenA, { footageAssetId: null })
    expect(cleared.footageAssetId).toBeNull()
    expect(cleared.footage).toBeNull()
  })

  it('rejects foreign footage with 404', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Ownership',
      scenes: [{ narration: 'X', duration: 1 }],
    })
    const footageB = await seedFootage(userIdB, 'clip-b.mp4')
    const sceneId = script.scenes![0].id
    const response = await raw('PATCH', `/scripts/${script.id}/scenes/${sceneId}`, tokenA, {
      footageAssetId: footageB.id,
    })
    expect(response.status).toBe(404)
  })

  it('allows deleting footage used only by scenes (SET NULL)', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'Xóa clip scene',
      scenes: [{ narration: 'Y', duration: 2 }],
    })
    const footage = await seedFootage(userIdA, 'only-scenes.mp4')
    const sceneId = script.scenes![0].id
    await json('PATCH', `/scripts/${script.id}/scenes/${sceneId}`, tokenA, { footageAssetId: footage.id })

    const removed = await raw('DELETE', `/footage/${footage.id}`, tokenA)
    expect(removed.status).toBe(200)

    const scene = await json('GET', `/scripts/${script.id}/scenes/${sceneId}`, tokenA)
    expect(scene.footageAssetId).toBeNull()
    expect(scene.footage).toBeNull()
  })

  it('blocks deleting footage referenced by a video job', async () => {
    const footage = await seedFootage(userIdA, 'job-bound.mp4')
    await prisma.videoJob.create({
      data: {
        userId: userIdA,
        footageAssetId: footage.id,
        status: VideoJobStatus.QUEUED,
      },
    })

    const blocked = await raw('DELETE', `/footage/${footage.id}`, tokenA)
    expect(blocked.status).toBe(409)
    const still = await prisma.footageAsset.findUnique({ where: { id: footage.id } })
    expect(still).not.toBeNull()
  })

  async function seedFootage(userId: string, originalName = 'clip-a.mp4') {
    const id = randomUUID()
    const dir = footageDir(userId, id)
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, 'source.mp4'), Buffer.from([0x00, 0x00, 0x00, 0x18]))
    return prisma.footageAsset.create({
      data: {
        id,
        userId,
        originalName,
        storedName: 'source.mp4',
        format: 'mp4',
        sizeBytes: 4,
        durationMs: 5000,
        width: 1080,
        height: 1920,
      },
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

  async function raw(method: string, pathName: string, token: string, body?: unknown) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${pathName}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  async function json(method: string, pathName: string, token: string, body?: unknown) {
    const response = await raw(method, pathName, token, body)
    const payload = await response.json()
    if (!response.ok) {
      throw new Error(`${method} ${pathName} -> ${response.status} ${JSON.stringify(payload)}`)
    }
    return payload
  }
})