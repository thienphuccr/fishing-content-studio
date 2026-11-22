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

const PASSWORD = 'Step4aDraftPass1!'
const USER_A = 'step4a-a@fishinglab.test'
const USER_B = 'step4a-b@fishinglab.test'

describe('POST /scripts/generate-draft', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let tokenA: string
  let tokenB: string
  let userIdA: string
  let previousProvider: string | undefined
  let previousFail: string | undefined

  beforeAll(async () => {
    previousProvider = process.env.LLM_PROVIDER
    previousFail = process.env.FAKE_LLM_FAIL
    process.env.LLM_PROVIDER = 'fake'
    delete process.env.FAKE_LLM_FAIL
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    const [a, b] = await Promise.all([
      prisma.user.create({
        data: { email: USER_A, passwordHash, displayName: '4A A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: '4A B', role: UserRole.MEMBER },
      }),
    ])
    userIdA = a.id
    tokenA = (await login(USER_A)).accessToken
    tokenB = (await login(USER_B)).accessToken
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER_A, USER_B] } } })
    await app.close()
    if (previousProvider === undefined) delete process.env.LLM_PROVIDER
    else process.env.LLM_PROVIDER = previousProvider
    if (previousFail === undefined) delete process.env.FAKE_LLM_FAIL
    else process.env.FAKE_LLM_FAIL = previousFail
  })

  it('requires JWT', async () => {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/generate-draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'câu mực đêm' }),
    })
    expect(response.status).toBe(401)
  })

  it('creates a DRAFT script with ~7 scenes (default 30s) from a topic', async () => {
    const created = await json('POST', '/scripts/generate-draft', tokenA, { topic: 'câu mực đêm ven bờ' })
    expect(created.status).toBe('DRAFT')
    expect(created.userId).toBe(userIdA)
    expect(created.ideaId).toBeNull()
    expect(created.scenes.length).toBeGreaterThanOrEqual(6)
    expect(created.scenes.length).toBeLessThanOrEqual(7)
    const total = created.scenes.reduce((sum: number, scene: { narration: string }) => sum + scene.narration.length, 0)
    expect(total).toBeLessThanOrEqual(320)
    expect(created.introduction).toMatch(/Bản nháp AI/)
    expect(created.hook).toBeTruthy()
    expect(created.conclusion).toBeTruthy()
    expect(created.caption).toBeTruthy()
    expect(created.hashtags.length).toBeGreaterThanOrEqual(3)
    expect(created.hashtags.length).toBeLessThanOrEqual(5)
  })

  it('uses content pillar stored on idea notes when generating draft', async () => {
    const idea = await json('POST', '/ideas', tokenA, {
      title: 'Quản lý ao bà ba mùa mưa',
      category: IdeaCategory.FISHING_KNOWLEDGE,
      notes: 'contentPillar=FISH_FARMING',
    })
    const created = await json('POST', '/scripts/generate-draft', tokenA, { ideaId: idea.id })
    expect(created.hashtags).toContain('#nuoica')
  })

  it('creates a draft from an owned idea and rejects another user idea', async () => {
    const ideaA = await json('POST', '/ideas', tokenA, {
      title: 'Câu khuya cửa sông',
      category: IdeaCategory.FISHING_TIPS,
      description: 'Gió nhẹ, đứng vững.',
    })
    const ideaB = await json('POST', '/ideas', tokenB, {
      title: 'Ý tưởng của B',
      category: IdeaCategory.ENTERTAINMENT,
    })

    const created = await json('POST', '/scripts/generate-draft', tokenA, { ideaId: ideaA.id })
    expect(created.ideaId).toBe(ideaA.id)
    expect(created.userId).toBe(userIdA)
    expect(created.scenes.length).toBeGreaterThanOrEqual(3)

    const foreign = await raw('POST', '/scripts/generate-draft', tokenA, { ideaId: ideaB.id })
    expect(foreign.status).toBe(400)
    const stolen = await raw('GET', `/scripts/${created.id}`, tokenB)
    expect(stolen.status).toBe(404)
  })

  it('does not persist invalid LLM output', async () => {
    const before = await prisma.script.count({ where: { userId: userIdA } })
    for (const fail of ['invalid_json', 'missing_field', 'too_long', 'bad_scene_count']) {
      process.env.FAKE_LLM_FAIL = fail
      const response = await raw('POST', '/scripts/generate-draft', tokenA, { topic: 'câu mực đêm' })
      expect(response.status).toBe(400)
      expect(await prisma.script.count({ where: { userId: userIdA } })).toBe(before)
    }
    delete process.env.FAKE_LLM_FAIL
  })

  it.each([
    ['upstream_503', 503],
    ['upstream_502', 503],
    ['upstream_429', 429],
    ['upstream_401', 502],
    ['upstream_403', 502],
    ['timeout', 504],
    ['missing_key', 500],
  ] as const)('maps LLM failure %s to HTTP %s and does not persist', async (fail, expectedStatus) => {
    const before = await prisma.script.count({ where: { userId: userIdA } })
    process.env.FAKE_LLM_FAIL = fail
    try {
      const response = await raw('POST', '/scripts/generate-draft', tokenA, { topic: 'map lỗi LLM' })
      expect(response.status).toBe(expectedStatus)
      expect(await prisma.script.count({ where: { userId: userIdA } })).toBe(before)
      const body = (await response.json()) as { message?: string }
      expect(typeof body.message).toBe('string')
      expect(String(body.message).length).toBeGreaterThan(0)
      if (fail === 'missing_key') {
        expect(String(body.message)).not.toMatch(/GEMINI_API_KEY/)
      }
    } finally {
      delete process.env.FAKE_LLM_FAIL
    }
  })

  it('rolls back the transaction when persist fails', async () => {
    const before = await prisma.script.count({ where: { userId: userIdA } })
    process.env.FAKE_LLM_FAIL = 'persist'
    try {
      const response = await raw('POST', '/scripts/generate-draft', tokenA, { topic: 'rollback persist' })
      expect(response.status).toBe(500)
      expect(await prisma.script.count({ where: { userId: userIdA } })).toBe(before)
    } finally {
      delete process.env.FAKE_LLM_FAIL
    }
  })

  it('rejects a duplicate in-flight generate for the same user', async () => {
    const [first, second] = await Promise.all([
      raw('POST', '/scripts/generate-draft', tokenA, { topic: 'song song 1' }),
      raw('POST', '/scripts/generate-draft', tokenA, { topic: 'song song 2' }),
    ])
    const statuses = [first.status, second.status].sort()
    expect(statuses).toEqual([201, 409])
  })

  it('keeps manual script and scene CRUD working', async () => {
    const script = await json('POST', '/scripts', tokenA, {
      title: 'CRUD sau 4A',
      scenes: [{ narration: 'một', duration: 3 }],
    })
    expect(script.scenes).toHaveLength(1)
    const added = await json('POST', `/scripts/${script.id}/scenes`, tokenA, { narration: 'hai', duration: 4 })
    expect(added.sceneOrder).toBe(2)
    const patched = await json('PATCH', `/scripts/${script.id}`, tokenA, { title: 'CRUD sau 4A patched' })
    expect(patched.title).toBe('CRUD sau 4A patched')
  })

  it('does not fall back to Fake when Gemini has no key', async () => {
    process.env.LLM_PROVIDER = 'gemini'
    const previousKey = process.env.GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY
    const before = await prisma.script.count({ where: { userId: userIdA } })
    try {
      const response = await raw('POST', '/scripts/generate-draft', tokenA, { topic: 'không fallback' })
      expect(response.status).toBe(500)
      const body = (await response.json()) as { message?: string }
      expect(String(body.message)).not.toMatch(/GEMINI_API_KEY/)
      expect(String(body.message)).toMatch(/Cấu hình LLM/)
      expect(await prisma.script.count({ where: { userId: userIdA } })).toBe(before)
    } finally {
      process.env.LLM_PROVIDER = 'fake'
      if (previousKey === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = previousKey
    }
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

  async function raw(method: string, path: string, token: string, body?: unknown) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  async function json(method: string, path: string, token: string, body?: unknown) {
    const response = await raw(method, path, token, body)
    const payload = await response.json()
    if (!response.ok) {
      throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(payload)}`)
    }
    return payload
  }
})
