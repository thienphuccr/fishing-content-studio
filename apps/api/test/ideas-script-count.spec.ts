import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step5713ScriptCount!'
const USER_A = 'step5713-a@fishinglab.test'
const USER_B = 'step5713-b@fishinglab.test'

type IdeaRow = {
  id: string
  scriptCount: number
  linkedScriptId: string | null
}

type Page<T> = {
  data: T[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

describe('GET /ideas scriptCount', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: '5713 A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: '5713 B', role: UserRole.MEMBER },
      }),
    ])
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
  })

  it('returns scriptCount 0, 1, and N with user isolation', async () => {
    const idea0 = await json('POST', '/ideas', tokenA, {
      title: 'Chủ đề chưa có kịch bản',
      category: IdeaCategory.FISHING_TIPS,
    })
    const idea1 = await json('POST', '/ideas', tokenA, {
      title: 'Chủ đề một kịch bản',
      category: IdeaCategory.FISHING_TIPS,
    })
    const script1 = await json('POST', '/scripts', tokenA, {
      title: 'Kịch bản 1',
      ideaId: idea1.id,
      scenes: [{ narration: 'một', duration: 3 }],
    })
    const ideaN = await json('POST', '/ideas', tokenA, {
      title: 'Chủ đề nhiều kịch bản',
      category: IdeaCategory.FISHING_TIPS,
    })
    await json('POST', '/scripts', tokenA, {
      title: 'Kịch bản A',
      ideaId: ideaN.id,
      scenes: [{ narration: 'a', duration: 3 }],
    })
    await json('POST', '/scripts', tokenA, {
      title: 'Kịch bản B',
      ideaId: ideaN.id,
      scenes: [{ narration: 'b', duration: 3 }],
    })
    const foreign = await json('POST', '/scripts', tokenB, {
      title: 'Không liên quan',
      scenes: [{ narration: 'x', duration: 3 }],
    })
    await prisma.script.update({ where: { id: foreign.id }, data: { ideaId: idea0.id } })
    // idea0 should still count only user A scripts — foreign script belongs to B

    const page = (await json('GET', '/ideas?search=Chủ đề', tokenA)) as Page<IdeaRow>
    expect(page.pagination.page).toBe(1)
    const row0 = page.data.find((r) => r.id === idea0.id)!
    const row1 = page.data.find((r) => r.id === idea1.id)!
    const rowN = page.data.find((r) => r.id === ideaN.id)!
    expect(row0.scriptCount).toBe(0)
    expect(row0.linkedScriptId).toBeNull()
    expect(row1.scriptCount).toBe(1)
    expect(row1.linkedScriptId).toBe(script1.id)
    expect(rowN.scriptCount).toBe(2)
    expect(rowN.linkedScriptId).toBeNull()

    const detail = (await json('GET', `/ideas/${idea1.id}`, tokenA)) as IdeaRow
    expect(detail.scriptCount).toBe(1)
    expect(detail.linkedScriptId).toBe(script1.id)

    const listedB = (await json('GET', '/ideas?search=Chủ đề', tokenB)) as Page<IdeaRow>
    expect(listedB.data.some((r) => r.id === idea0.id)).toBe(false)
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
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const payload = await response.json()
    if (!response.ok) {
      throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(payload)}`)
    }
    return payload
  }
})