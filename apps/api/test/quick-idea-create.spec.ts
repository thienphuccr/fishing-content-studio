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
import { mergeIdeaNotesMetadata, parseContentPillarFromNotes } from '@fcs/shared'

loadEnv({ path: '../../.env' })

const PASSWORD = 'QuickIdeaV2!'
const EMAIL = 'quick-idea-v2@fishinglab.test'

describe('POST /ideas/quick', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let token: string

  beforeAll(async () => {
    process.env.LLM_PROVIDER = 'fake'
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await prisma.user.create({
      data: { email: EMAIL, passwordHash, displayName: 'Quick Idea', role: UserRole.MEMBER },
    })
    const loginRes = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    })
    const loginJson = await loginRes.json()
    token = loginJson.accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await app.close()
  })

  async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body != null ? JSON.stringify(body) : undefined,
    })
    expect(res.ok).toBe(true)
    return res.json() as Promise<T>
  }

  it('lưu chỉ tiêu đề khi tiêu đề mơ hồ (fake không phân loại)', async () => {
    const row = await api<{ title: string; notes: string; meta: { enrichedBy: string | null } }>('POST', '/ideas/quick', {
      title: 'Video tuần sau',
    })
    expect(row.title).toBe('Video tuần sau')
    expect(row.meta.enrichedBy).toBeNull()
    expect(row.notes).toBe('')
  })

  it('phân loại tiêu đề câu ngâm biển sâu', async () => {
    const row = await api<{
      title: string
      notes: string
      category: IdeaCategory
      description: string
      meta: { enrichedBy: string | null; classifyReason?: string }
    }>('POST', '/ideas/quick', { title: 'Kỹ thuật câu ngâm biển sâu 100–150 m' })
    expect(row.meta.enrichedBy).toBe('gemini')
    expect(row.meta.classifyReason).toBe('ok')
    expect(parseContentPillarFromNotes(row.notes)).toBe('FISHING')
    expect(row.category).toBe(IdeaCategory.FISHING_TIPS)
    expect(row.description.length).toBeGreaterThan(0)
  })

  it('phân loại gear / biển từ tiêu đề (fake heuristic)', async () => {
    const sea = await api<{ notes: string; meta: { enrichedBy: string | null } }>('POST', '/ideas/quick', {
      title: 'Câu mực đêm trên biển',
    })
    expect(sea.meta.enrichedBy).toBe('gemini')
    expect(parseContentPillarFromNotes(sea.notes)).toBe('FISHING')

    const gear = await api<{ notes: string; category: IdeaCategory; meta: { enrichedBy: string | null } }>(
      'POST',
      '/ideas/quick',
      { title: 'Khi nào đổi dây PE 8 lb?' },
    )
    expect(gear.meta.enrichedBy).toBe('gemini')
    expect(parseContentPillarFromNotes(gear.notes)).toBe('FISHING_GEAR')
    expect(gear.category).toBe(IdeaCategory.GEAR_REVIEW)
  })

  it('Gemini lỗi vẫn lưu được chỉ tiêu đề', async () => {
    const prev = process.env.FAKE_LLM_FAIL
    process.env.FAKE_LLM_FAIL = 'upstream_503'
  try {
      const res = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas/quick`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: 'Khi nào đổi dây PE 8 lb?' }),
      })
      expect(res.ok).toBe(true)
      const row = (await res.json()) as {
        title: string
        meta: { enrichedBy: string | null; userMessage?: string }
        notes: string
      }
      expect(row.title).toBe('Khi nào đổi dây PE 8 lb?')
      expect(row.meta.enrichedBy).toBeNull()
      expect(row.meta.classifyReason).toBe('llm_upstream')
      expect(row.meta.userMessage).toMatch(/AI chưa bổ sung/)
      expect(row.notes).not.toContain('contentPillar=')
    } finally {
      if (prev == null) delete process.env.FAKE_LLM_FAIL
      else process.env.FAKE_LLM_FAIL = prev
    }
  })

  it('không cho gán trùng số tập Lab', async () => {
    const notes = mergeIdeaNotesMetadata('', { labEpisode: 99 })
    await api('POST', '/ideas', {
      title: 'Ý tưởng tập 99',
      category: IdeaCategory.FISHING_TIPS,
      notes,
    })
    const res = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Trùng tập',
        category: IdeaCategory.FISHING_TIPS,
        notes,
      }),
    })
    expect(res.status).toBe(400)
  })
})