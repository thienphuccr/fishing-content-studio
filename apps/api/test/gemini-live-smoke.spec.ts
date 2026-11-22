import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'

loadEnv({ path: '../../.env' })

const LIVE = process.env.GEMINI_LIVE_SMOKE === '1'
const MAX_GEMINI_CALLS = 2
const REPO_ROOT = path.resolve(__dirname, '../../..')
const REPORT_PATH = path.join(REPO_ROOT, 'storage', 'gemini-live-smoke-report.json')

function sanitizeForReport(value: unknown): unknown {
  if (value == null) return value
  if (typeof value === 'string') {
    return value
      .replace(/\bAIza[\w-]{10,}\b/gi, '[REDACTED]')
      .replace(/\bAQ\.[\w-]+\b/g, '[REDACTED]')
      .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
  }
  if (Array.isArray(value)) return value.map(sanitizeForReport)
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (/api[_-]?key|authorization|token/i.test(key)) {
        out[key] = '[REDACTED]'
      } else {
        out[key] = sanitizeForReport(entry)
      }
    }
    return out
  }
  return value
}

describe.runIf(LIVE)('Gemini live smoke (opt-in)', () => {
  let app: INestApplication
  let baseUrl: string
  let token: string
  let r1Ok = false
  const report: Record<string, unknown> = {
    phase: '5.7.2-live',
    geminiCallsBudget: MAX_GEMINI_CALLS,
    r1: null as unknown,
    r2: null as unknown,
  }

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    const email = process.env.SEED_EMAIL?.trim()
    const password = process.env.SEED_PASSWORD?.trim()
    if (!email || !password) throw new Error('Thiếu SEED_EMAIL/SEED_PASSWORD trong .env')
    const loginRes = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!loginRes.ok) throw new Error(`Login failed ${loginRes.status}`)
    token = ((await loginRes.json()) as { accessToken: string }).accessToken
  }, 120_000)

  afterAll(async () => {
    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true })
    fs.writeFileSync(REPORT_PATH, JSON.stringify(sanitizeForReport(report), null, 2), 'utf8')
    await app.close()
  })

  it('R1 POST /ideas/suggest (FISHING x3) — max 1 Gemini call', async () => {
    const started = Date.now()
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas/suggest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ count: 3, pillars: ['FISHING'] }),
    })
    const body = await response.json().catch(() => null)
    report.r1 = sanitizeForReport({
      status: response.status,
      durationMs: Date.now() - started,
      body,
    })
    const okStatus = response.status === 200 || response.status === 201
    const items = Array.isArray(body) ? body : (body as { suggestions?: unknown[] })?.suggestions
    r1Ok = okStatus && Array.isArray(items) && items.length > 0
    expect(okStatus, `ideas/suggest status ${response.status}`).toBe(true)
    expect(Array.isArray(items)).toBe(true)
    expect(items!.length).toBeGreaterThan(0)
    const titles = new Set(items!.map((row: { title: string }) => row.title.trim().toLowerCase()))
    expect(titles.size).toBe(items!.length)
    expect(items!.every((row: { pillar: string }) => row.pillar === 'FISHING')).toBe(true)
  }, 120_000)

  it('R2 POST /scripts/generate-draft — skipped when R1 failed', async () => {
    if (!r1Ok) {
      report.r2 = { skipped: true, reason: 'R1 thất bại — không gọi Gemini lần 2' }
      return
    }

    const r1 = report.r1 as {
      body?: {
        title: string
        hook: string
        contentAngle: string
        targetAudience: string
        appealReason: string
        pillar: string
        suggestedCategory: string
      }[]
    }
    const pick = r1.body?.[0]
    if (!pick) {
      report.r2 = { skipped: true, reason: 'R1 không có gợi ý' }
      return
    }

    const ideaRes = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/ideas/from-suggestion`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(pick),
    })
    const idea = (await ideaRes.json()) as { id: string }
    expect(ideaRes.status).toBe(201)

    const started = Date.now()
    const response = await fetch(`${baseUrl}/${API_GLOBAL_PREFIX}/scripts/generate-draft`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ideaId: idea.id, targetDurationSec: 30, maxScenes: 8 }),
    })
    const body = await response.json().catch(() => null)
    report.r2 = sanitizeForReport({
      status: response.status,
      durationMs: Date.now() - started,
      ideaId: idea.id,
      ideaTitle: pick.title,
      body,
    })
    expect(response.status).toBe(201)
    expect(body.status).toBe('DRAFT')
    expect(body.scenes.length).toBeGreaterThanOrEqual(4)
    expect(body.scenes.length).toBeLessThanOrEqual(8)
    expect(body.hook).toBeTruthy()
  }, 120_000)
})