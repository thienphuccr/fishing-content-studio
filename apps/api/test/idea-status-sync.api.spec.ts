import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, IdeaStatus, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'IdeaSync9912!'
const USER = 'idea-sync@fishinglab.test'

type IdeaRow = { id: string; status: string; scriptCount?: number; publishedScriptCount?: number }

describe('Idea status sync via Script lifecycle', () => {
  let app: INestApplication
  let prisma: PrismaService
  let baseUrl: string
  let token: string

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false })
    configureApp(app)
    await app.listen(0)
    baseUrl = await app.getUrl()
    prisma = app.get(PrismaService)
    const passwordHash = await bcrypt.hash(PASSWORD, 10)
    await prisma.user.deleteMany({ where: { email: USER } })
    await prisma.user.create({
      data: { email: USER, passwordHash, displayName: 'Idea Sync', role: UserRole.MEMBER },
    })
    token = (await login()).accessToken
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER } })
    await app.close()
  })

  it('moves BACKLOG and SELECTED to IN_PRODUCTION when script is saved', async () => {
    const backlog = await json('POST', '/ideas', {
      title: 'Sync backlog',
      category: IdeaCategory.FISHING_TIPS,
    })
    expect((await getIdea(backlog.id)).status).toBe('BACKLOG')

    await json('POST', '/scripts', {
      title: 'Kịch bản backlog',
      ideaId: backlog.id,
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(backlog.id)).status).toBe('IN_PRODUCTION')

    const selected = await json('POST', '/ideas', {
      title: 'Sync selected',
      category: IdeaCategory.FISHING_TIPS,
      status: IdeaStatus.SELECTED,
    })
    await json('POST', '/scripts', {
      title: 'Kịch bản selected',
      ideaId: selected.id,
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(selected.id)).status).toBe('IN_PRODUCTION')
  })

  it('does not change ARCHIVED or COMPLETED when adding another script', async () => {
    const archived = await json('POST', '/ideas', {
      title: 'Archived idea 2',
      category: IdeaCategory.FISHING_TIPS,
      status: IdeaStatus.ARCHIVED,
    })
    await json('POST', '/scripts', {
      title: 'Script on archived',
      ideaId: archived.id,
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(archived.id)).status).toBe('ARCHIVED')

    const completed = await json('POST', '/ideas', {
      title: 'Completed idea',
      category: IdeaCategory.FISHING_TIPS,
      status: IdeaStatus.COMPLETED,
    })
    await json('POST', '/scripts', {
      title: 'Extra script',
      ideaId: completed.id,
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(completed.id)).status).toBe('COMPLETED')
  })

  it('sets COMPLETED only after mark-published, not after video PREVIEW_READY', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'Publish gate',
      category: IdeaCategory.FISHING_TIPS,
    })
    const script = await json('POST', '/scripts', {
      title: 'Needs publish',
      ideaId: idea.id,
      scenes: [{ narration: 'n', duration: 3 }],
    })
    expect((await getIdea(idea.id)).status).toBe('IN_PRODUCTION')

    const user = await prisma.user.findFirstOrThrow({ where: { email: USER } })
    await prisma.videoJob.create({
      data: {
        userId: user.id,
        scriptId: script.id,
        renderKind: 'SCRIPT_IMAGES',
        status: 'PREVIEW_READY',
        overlayText: '',
        narration: 'n',
        voiceName: 'vi-VN-HoaiMyNeural',
      },
    })
    expect((await getIdea(idea.id)).status).toBe('IN_PRODUCTION')

    await json('PATCH', `/scripts/${script.id}`, { status: 'APPROVED' })
    await json('POST', `/scripts/${script.id}/mark-published`, {
      confirm: true,
      publishedAt: '2026-11-22T10:00:00.000Z',
      tiktokUrl: 'https://www.tiktok.com/@demo/video/gate',
    })
    expect((await getIdea(idea.id)).status).toBe('COMPLETED')
  })

  it('mark-published is idempotent and multi-script partial publish keeps COMPLETED after first publish', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'Multi script',
      category: IdeaCategory.FISHING_TIPS,
    })
    const scriptA = await json('POST', '/scripts', {
      title: 'A',
      ideaId: idea.id,
      scenes: [{ narration: 'a', duration: 2 }],
    })
    const scriptB = await json('POST', '/scripts', {
      title: 'B',
      ideaId: idea.id,
      scenes: [{ narration: 'b', duration: 2 }],
    })
    await json('PATCH', `/scripts/${scriptA.id}`, { status: 'APPROVED' })
    const pubBody = {
      confirm: true,
      publishedAt: '2026-11-22T11:00:00.000Z',
      tiktokUrl: 'https://www.tiktok.com/@demo/video/multi',
    }
    await json('POST', `/scripts/${scriptA.id}/mark-published`, pubBody)
    expect((await getIdea(idea.id)).status).toBe('COMPLETED')
    await json('POST', `/scripts/${scriptA.id}/mark-published`, pubBody)
    expect((await getIdea(idea.id)).status).toBe('COMPLETED')

    await json('POST', '/scripts', {
      title: 'C',
      ideaId: idea.id,
      scenes: [{ narration: 'c', duration: 2 }],
    })
    expect((await getIdea(idea.id)).status).toBe('COMPLETED')

    const ideaAfterB = (await getIdea(idea.id)) as IdeaRow
    expect(ideaAfterB.scriptCount).toBe(3)
    expect(ideaAfterB.publishedScriptCount).toBe(1)
    expect(scriptB.id).toBeTruthy()
  })

  it('leaves unrelated ideas unchanged when script has no ideaId', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'No link',
      category: IdeaCategory.FISHING_TIPS,
    })
    await json('POST', '/scripts', {
      title: 'Orphan',
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(idea.id)).status).toBe('BACKLOG')
  })

  it('does not overwrite manual user status unless sync rules apply', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'User backlog manual',
      category: IdeaCategory.FISHING_TIPS,
    })
    await json('PATCH', `/ideas/${idea.id}`, { status: IdeaStatus.SELECTED })
    await json('POST', '/scripts', {
      title: 'Promote',
      ideaId: idea.id,
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(idea.id)).status).toBe('IN_PRODUCTION')
    await json('PATCH', `/ideas/${idea.id}`, { status: IdeaStatus.SELECTED })
    await json('POST', '/scripts', {
      title: 'Second',
      ideaId: idea.id,
      scenes: [{ narration: 'n2', duration: 2 }],
    })
    expect((await getIdea(idea.id)).status).toBe('IN_PRODUCTION')
  })

  it('parallel mark-published calls stay consistent', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'Parallel publish',
      category: IdeaCategory.FISHING_TIPS,
    })
    const scripts = await Promise.all(
      [1, 2].map((i) =>
        json('POST', '/scripts', {
          title: `P${i}`,
          ideaId: idea.id,
          scenes: [{ narration: `n${i}`, duration: 2 }],
        }),
      ),
    )
    for (const s of scripts) await json('PATCH', `/scripts/${s.id}`, { status: 'APPROVED' })
    const pub = {
      confirm: true,
      publishedAt: '2026-11-22T12:00:00.000Z',
      tiktokUrl: 'https://www.tiktok.com/@demo/video/parallel',
    }
    await Promise.all(scripts.map((s) => json('POST', `/scripts/${s.id}/mark-published`, pub)))
    const row = await getIdea(idea.id)
    expect(row.status).toBe('COMPLETED')
    expect(row.publishedScriptCount).toBe(2)
  })

  it('preserves user manual IN_PRODUCTION when adding scripts (no downgrade)', async () => {
    const idea = await json('POST', '/ideas', {
      title: 'Manual production',
      category: IdeaCategory.FISHING_TIPS,
      status: IdeaStatus.IN_PRODUCTION,
    })
    await json('POST', '/scripts', {
      title: 'Linked',
      ideaId: idea.id,
      scenes: [{ narration: 'n', duration: 2 }],
    })
    expect((await getIdea(idea.id)).status).toBe('IN_PRODUCTION')
  })

  async function getIdea(id: string) {
    return (await json('GET', `/ideas/${id}`)) as IdeaRow
  }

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
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(payload)}`)
    return payload
  }
})