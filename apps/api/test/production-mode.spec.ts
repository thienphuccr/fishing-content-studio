import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ScriptProductionMode, UserRole } from '@prisma/client'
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

const PASSWORD = 'Step50ProdPass1!'
const USER_A = 'step50-a@fishinglab.test'
const USER_B = 'step50-b@fishinglab.test'

describe('Script productionMode (5.0)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let userIdA: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const user = await prisma.user.create({
      data: { email: USER_A, passwordHash, displayName: '5.0 A', role: UserRole.MEMBER },
    })
    userIdA = user.id
    tokenA = (await login(USER_A)).accessToken
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('defaults generate-draft to AI_GENERATED', async () => {
    process.env.LLM_PROVIDER = 'fake'
    const created = await json('POST', '/scripts/generate-draft', tokenA, { topic: 'câu đêm 5.0' })
    expect(created.productionMode).toBe(ScriptProductionMode.AI_GENERATED)
    expect(created.sourceFootageId).toBeNull()
  })

  it('creates FROM_FOOTAGE with owned source clip embed', async () => {
    const footage = await seedFootage(userIdA)
    const created = await json('POST', '/scripts', tokenA, {
      title: 'Từ tư liệu 5.0',
      productionMode: ScriptProductionMode.FROM_FOOTAGE,
      sourceFootageId: footage.id,
      status: 'DRAFT',
    })
    expect(created.productionMode).toBe(ScriptProductionMode.FROM_FOOTAGE)
    expect(created.sourceFootageId).toBe(footage.id)
    expect(created.sourceFootage?.originalName).toBe('clip-5.0.mp4')
  })

  it('rejects FROM_FOOTAGE without clip and foreign clip', async () => {
    const missing = await raw('POST', '/scripts', tokenA, {
      title: 'Thiếu clip',
      productionMode: ScriptProductionMode.FROM_FOOTAGE,
    })
    expect(missing.status).toBe(400)

    const userB = await prisma.user.create({
      data: { email: USER_B, passwordHash: await bcrypt.hash(PASSWORD, 10), displayName: '5.0 B', role: UserRole.MEMBER },
    })
    const foreignClip = await seedFootage(userB.id, 'foreign.mp4')
    const foreign = await raw('POST', '/scripts', tokenA, {
      title: 'Clip lạ',
      productionMode: ScriptProductionMode.FROM_FOOTAGE,
      sourceFootageId: foreignClip.id,
    })
    expect(foreign.status).toBe(404)
  })

  async function seedFootage(userId: string, originalName = 'clip-5.0.mp4') {
    const id = randomUUID()
    await fs.mkdir(footageDir(userId, id), { recursive: true })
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