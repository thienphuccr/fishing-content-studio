import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, IdeaStatus, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { orderByFieldWithId } from '../src/common/pagination'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'IdeasSort9901!'
const USER = 'ideas-sort@fishinglab.test'

type IdeaRow = { id: string; title: string; createdAt: string; updatedAt: string; status: string }

type Page<T> = { data: T[]; pagination: { page: number; total: number } }

describe('GET /ideas sort by createdAt', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let token: string
  let userId: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: USER } })
    const user = await prisma.user.create({
      data: { email: USER, passwordHash, displayName: 'Ideas Sort', role: UserRole.MEMBER },
    })
    userId = user.id
    token = (await login()).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER } })
    await app.close()
  })

  it('orderByFieldWithId tie-breaks on id', () => {
    const rows = orderByFieldWithId('createdAt', ['createdAt', 'title'], 'createdAt', 'desc')
    expect(rows).toEqual([{ createdAt: 'desc' }, { id: 'desc' }])
  })

  it('defaults to createdAt desc (newest first)', async () => {
    const older = await json('POST', '/ideas', { title: 'Sort older', category: IdeaCategory.FISHING_TIPS })
    await new Promise((r) => setTimeout(r, 15))
    const newer = await json('POST', '/ideas', { title: 'Sort newer', category: IdeaCategory.FISHING_TIPS })

    const list = (await json('GET', '/ideas')) as Page<IdeaRow>
    const ids = list.data.map((r) => r.id)
    expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id))
  })

  it('supports createdAt asc (oldest first)', async () => {
    const page = (await json('GET', '/ideas?sort=createdAt&order=asc&search=Sort')) as Page<IdeaRow>
    const titles = page.data.map((r) => r.title)
    expect(titles).toEqual(['Sort older', 'Sort newer'])
  })

  it('keeps createdAt order after status-only patch', async () => {
    const idea = (await json('GET', '/ideas?search=Sort%20older')) as Page<IdeaRow>
    const row = idea.data[0]!
    await json('PATCH', `/ideas/${row.id}`, { status: IdeaStatus.SELECTED })
    await prisma.idea.update({
      where: { id: row.id },
      data: { updatedAt: new Date('2099-01-01T00:00:00.000Z') },
    })

    const list = (await json('GET', '/ideas?search=Sort&sort=createdAt&order=desc')) as Page<IdeaRow>
    expect(list.data.map((r) => r.title)).toEqual(['Sort newer', 'Sort older'])
    const asc = (await json('GET', '/ideas?search=Sort&sort=createdAt&order=asc')) as Page<IdeaRow>
    expect(asc.data.map((r) => r.title)).toEqual(['Sort older', 'Sort newer'])
  })

  it('applies sort before pagination with filter', async () => {
    const page = (await json('GET', '/ideas?search=Sort&limit=1&page=1&sort=createdAt&order=desc')) as Page<IdeaRow>
    expect(page.data).toHaveLength(1)
    expect(page.data[0]!.title).toBe('Sort newer')
    expect(page.pagination.total).toBeGreaterThanOrEqual(2)
  })

  it('stable order when createdAt matches (id desc)', async () => {
    const sameTime = new Date('2026-06-15T10:00:00.000Z')
    const a = await prisma.idea.create({
      data: {
        userId,
        title: 'Tie A',
        description: '',
        category: IdeaCategory.FISHING_TIPS,
        targetAudience: '',
        contentAngle: '',
        createdAt: sameTime,
        updatedAt: sameTime,
      },
    })
    const b = await prisma.idea.create({
      data: {
        userId,
        title: 'Tie B',
        description: '',
        category: IdeaCategory.FISHING_TIPS,
        targetAudience: '',
        contentAngle: '',
        createdAt: sameTime,
        updatedAt: sameTime,
      },
    })
    const list = (await json('GET', '/ideas?search=Tie&sort=createdAt&order=desc')) as Page<IdeaRow>
    const ids = list.data.map((r) => r.id)
    expect(ids.indexOf(b.id)).toBeLessThan(ids.indexOf(a.id))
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

  async function json(method: string, path: string, body?: unknown) {
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const payload = await response.json()
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}`)
    return payload
  }
})