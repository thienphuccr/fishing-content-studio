import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { NestFactory } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

loadEnv({ path: '../../.env' })
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

const OTHER_EMAIL = 'owner-b@fishinglab.test'
const OTHER_PASSWORD = 'OtherUserPass1!'

type Page<T> = { data: T[]; pagination: { page: number; limit: number; total: number; totalPages: number } }

describe('auth and ownership', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let adminToken: string
  let otherToken: string
  let adminIdeaId: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)

    const passwordHash = await bcrypt.hash(OTHER_PASSWORD, 10)
    await prisma.user.upsert({
      where: { email: OTHER_EMAIL },
      update: { passwordHash, displayName: 'User B', role: UserRole.MEMBER },
      create: {
        email: OTHER_EMAIL,
        passwordHash,
        displayName: 'User B',
        role: UserRole.MEMBER,
      },
    })

    const adminLogin = await login(process.env.SEED_EMAIL!, process.env.SEED_PASSWORD!)
    adminToken = adminLogin.accessToken
    const otherLogin = await login(OTHER_EMAIL, OTHER_PASSWORD)
    otherToken = otherLogin.accessToken

    const ideas = (await api('GET', '/ideas', adminToken)) as Page<{ id: string }>
    adminIdeaId = ideas.data[0]?.id
  }, 30000)

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: OTHER_EMAIL } })
    await app.close()
  })

  it('logs in with valid credentials and omits passwordHash', async () => {
    const body = await login(process.env.SEED_EMAIL!, process.env.SEED_PASSWORD!)
    expect(body.accessToken).toBeTruthy()
    expect(body.user.email).toBe(process.env.SEED_EMAIL)
    expect(body.user.role).toBe('ADMIN')
    expect(body.user).not.toHaveProperty('passwordHash')
  })

  it('rejects invalid credentials', async () => {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: process.env.SEED_EMAIL, password: 'wrong-password' }),
    })
    expect(response.status).toBe(401)
    const body = await response.json()
    expect(body).not.toHaveProperty('passwordHash')
    expect(JSON.stringify(body)).not.toMatch(/passwordHash/i)
  })

  it('rejects unknown email with the same generic 401', async () => {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing-user@fishinglab.test', password: 'SomePass12!' }),
    })
    expect(response.status).toBe(401)
    const body = await response.json()
    expect(body.message).toBe('Email hoặc mật khẩu không đúng.')
  })

  it('rejects personal APIs without a token', async () => {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas`)
    expect(response.status).toBe(401)
    const me = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/me`)
    expect(me.status).toBe(401)
  })

  it('rejects invalid and expired bearer tokens', async () => {
    const invalid = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/me`, {
      headers: { Authorization: 'Bearer not-a-jwt' },
    })
    expect(invalid.status).toBe(401)

    const admin = await login(process.env.SEED_EMAIL!, process.env.SEED_PASSWORD!)
    const jwt = new JwtService({ secret: process.env.JWT_SECRET })
    const expired = await jwt.signAsync({
      sub: admin.user.id,
      email: admin.user.email,
      role: admin.user.role,
      exp: Math.floor(Date.now() / 1000) - 60,
    })
    const stale = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas`, {
      headers: { Authorization: `Bearer ${expired}` },
    })
    expect(stale.status).toBe(401)
  })

  it("does not list another user's ideas", async () => {
    const adminIdeas = (await api('GET', '/ideas', adminToken)) as Page<{ id: string }>
    const otherIdeas = (await api('GET', '/ideas', otherToken)) as Page<{ id: string }>
    expect(adminIdeas.data.length).toBeGreaterThan(0)
    expect(otherIdeas.data).toEqual([])
    expect(adminIdeas.pagination.total).toBeGreaterThan(0)
    expect(adminIdeas.data.some((idea) => idea.id === adminIdeaId)).toBe(true)
  })

  it("does not allow user B to read or patch user A's idea", async () => {
    expect(adminIdeaId).toBeTruthy()
    const read = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas/${adminIdeaId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    })
    expect(read.status).toBe(404)
    const patch = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas/${adminIdeaId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${otherToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'hacked' }),
    })
    expect(patch.status).toBe(404)
  })

  async function login(email: string, password: string) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    expect(response.ok).toBe(true)
    return response.json() as Promise<{
      accessToken: string
      user: { id: string; email: string; role: string; passwordHash?: string }
    }>
  }

  async function api(method: string, path: string, token: string) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(response.ok).toBe(true)
    return response.json()
  }
})
