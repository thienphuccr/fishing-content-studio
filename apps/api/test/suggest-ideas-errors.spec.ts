import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step5710SuggestPass!'
const USER = 'step5710-suggest@fishinglab.test'

describe('POST /ideas/suggest — LLM errors', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let token: string
  let userId: string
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
    await prisma.user.deleteMany({ where: { email: USER } })
    const user = await prisma.user.create({
      data: { email: USER, passwordHash, displayName: '5710 Suggest', role: UserRole.MEMBER },
    })
    userId = user.id
    token = (await login()).accessToken
  })

  afterAll(async () => {
    if (previousProvider === undefined) delete process.env.LLM_PROVIDER
    else process.env.LLM_PROVIDER = previousProvider
    if (previousFail === undefined) delete process.env.FAKE_LLM_FAIL
    else process.env.FAKE_LLM_FAIL = previousFail
    await prisma.user.deleteMany({ where: { email: USER } })
    await app.close()
  })

  it('rejects invalid LLM output with 400', async () => {
    for (const fail of ['invalid_json', 'missing_field'] as const) {
      process.env.FAKE_LLM_FAIL = fail
      const response = await raw('POST', '/ideas/suggest', { count: 2, pillars: ['FISHING'] })
      expect(response.status).toBe(400)
      const body = (await response.json()) as { message?: string }
      expect(typeof body.message).toBe('string')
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
  ] as const)('maps LLM failure %s to HTTP %s', async (fail, expectedStatus) => {
    const before = await prisma.idea.count({ where: { userId } })
    process.env.FAKE_LLM_FAIL = fail
    try {
      const response = await raw('POST', '/ideas/suggest', { count: 2 })
      expect(response.status).toBe(expectedStatus)
      expect(await prisma.idea.count({ where: { userId } })).toBe(before)
      const body = (await response.json()) as { message?: string }
      expect(typeof body.message).toBe('string')
      expect(String(body.message).length).toBeGreaterThan(0)
      if (fail === 'timeout') {
        expect(String(body.message)).toMatch(/gợi ý chủ đề quá thời gian/i)
      }
      if (fail === 'missing_key') {
        expect(String(body.message)).not.toMatch(/GEMINI_API_KEY/)
      }
      if (expectedStatus === 503) {
        expect(String(body.message)).toMatch(/tạm thời không khả dụng/i)
      }
      if (expectedStatus === 429) {
        expect(String(body.message)).toMatch(/giới hạn tần suất/i)
      }
    } finally {
      delete process.env.FAKE_LLM_FAIL
    }
  })

  async function login() {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: USER, password: PASSWORD }),
    })
    expect(response.ok).toBe(true)
    return response.json() as Promise<{ accessToken: string }>
  }

  async function raw(method: string, path: string, body?: unknown) {
    return fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  }
})