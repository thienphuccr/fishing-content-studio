import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { IdeaCategory, IdeaPriority, IdeaStatus, PostPlatform, ProductCategory, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { config as loadEnv } from 'dotenv'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'
import { configureApp } from '../src/app.setup'
import { API_GLOBAL_PREFIX } from '../src/common/http'
import { PrismaService } from '../src/database/prisma.service'

loadEnv({ path: '../../.env' })

const PASSWORD = 'Step3CrudPass1!'
const USER_A = 'step3-a@fishinglab.test'
const USER_B = 'step3-b@fishinglab.test'

type Page<T> = {
  data: T[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

describe('CRUD, validation, pagination, nested ownership, dashboard', () => {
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
        data: { email: USER_A, passwordHash, displayName: 'Step3 A', role: UserRole.MEMBER },
      }),
      prisma.user.create({
        data: { email: USER_B, passwordHash, displayName: 'Step3 B', role: UserRole.MEMBER },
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

  it('creates, reads, updates, lists and deletes an idea', async () => {
    const created = await json('POST', '/ideas', tokenA, {
      title: 'CRUD idea unique-alpha',
      category: IdeaCategory.FISHING_TIPS,
      description: 'desc',
      priority: IdeaPriority.HIGH,
      status: IdeaStatus.BACKLOG,
    })
    expect(created.id).toBeTruthy()
    expect(created.userId).toBe(userIdA)
    expect(created.title).toBe('CRUD idea unique-alpha')

    const detail = await json('GET', `/ideas/${created.id}`, tokenA)
    expect(detail.id).toBe(created.id)

    const patched = await json('PATCH', `/ideas/${created.id}`, tokenA, { title: 'CRUD idea patched' })
    expect(patched.title).toBe('CRUD idea patched')

    const listed = (await json('GET', '/ideas', tokenA)) as Page<{ id: string }>
    expect(listed.data.some((row) => row.id === created.id)).toBe(true)
    expect(listed.pagination.total).toBeGreaterThanOrEqual(1)

    const removed = await json('DELETE', `/ideas/${created.id}`, tokenA)
    expect(removed.ok).toBe(true)
    const missing = await raw('GET', `/ideas/${created.id}`, tokenA)
    expect(missing.status).toBe(404)
  })

  it('rejects invalid idea payloads and client-supplied userId', async () => {
    const missingTitle = await raw('POST', '/ideas', tokenA, { category: IdeaCategory.GEAR_REVIEW })
    expect(missingTitle.status).toBe(400)
    const body = await missingTitle.json()
    expect(body.statusCode).toBe(400)
    expect(body.message).toBeTruthy()

    const forbiddenUserId = await raw('POST', '/ideas', tokenA, {
      title: 'hack owner',
      category: IdeaCategory.GEAR_REVIEW,
      userId: userIdB,
    })
    expect(forbiddenUserId.status).toBe(400)

    const badSort = await raw('GET', '/ideas?sort=userId', tokenA)
    expect(badSort.status).toBe(400)

    const hugeLimit = await raw('GET', '/ideas?limit=1000', tokenA)
    expect(hugeLimit.status).toBe(400)

    const numericSearch = await raw('GET', '/ideas?search=8000', tokenA)
    expect(numericSearch.status).toBe(200)
  })

  it('supports search, filter, sort and pagination on ideas', async () => {
    const titles = ['Zebra search-marker', 'Alpha search-marker', 'Middle other']
    const created = []
    for (const title of titles) {
      created.push(
        await json('POST', '/ideas', tokenA, {
          title,
          category: IdeaCategory.FISHING_KNOWLEDGE,
          status: title.includes('search-marker') ? IdeaStatus.SELECTED : IdeaStatus.BACKLOG,
          priority: IdeaPriority.LOW,
        }),
      )
    }

    const searched = (await json('GET', '/ideas?search=search-marker', tokenA)) as Page<{ title: string }>
    expect(searched.data.every((row) => row.title.includes('search-marker'))).toBe(true)
    expect(searched.pagination.total).toBeGreaterThanOrEqual(2)

    const filtered = (await json(
      'GET',
      `/ideas?status=${IdeaStatus.SELECTED}&category=${IdeaCategory.FISHING_KNOWLEDGE}`,
      tokenA,
    )) as Page<{ status: string; category: string }>
    expect(filtered.data.every((row) => row.status === IdeaStatus.SELECTED)).toBe(true)

    const sorted = (await json('GET', '/ideas?search=search-marker&sort=title&order=asc', tokenA)) as Page<{
      title: string
    }>
    const sortedTitles = sorted.data.map((row) => row.title)
    expect(sortedTitles).toEqual([...sortedTitles].sort((a, b) => a.localeCompare(b)))

    const page1 = (await json('GET', '/ideas?limit=1&page=1&sort=title&order=asc', tokenA)) as Page<unknown>
    expect(page1.data).toHaveLength(1)
    expect(page1.pagination.page).toBe(1)
    expect(page1.pagination.limit).toBe(1)
    expect(page1.pagination.total).toBeGreaterThanOrEqual(3)
    expect(page1.pagination.totalPages).toBeGreaterThanOrEqual(3)
  })

  it('user B cannot read, update or delete user A resources', async () => {
    const idea = await json('POST', '/ideas', tokenA, {
      title: 'owned-by-A',
      category: IdeaCategory.ENTERTAINMENT,
    })
    const script = await json('POST', '/scripts', tokenA, { title: 'script-A' })
    const post = await json('POST', '/calendar', tokenA, {
      title: 'post-A',
      platform: PostPlatform.TIKTOK,
    })
    const product = await json('POST', '/products', tokenA, {
      name: 'product-A',
      category: ProductCategory.ROD,
    })
    const snapshot = await json('POST', '/analytics', tokenA, {
      contentPostId: post.id,
      views: 12,
    })

    const foreign = [
      { path: `/ideas/${idea.id}`, patch: { title: 'hacked' } },
      { path: `/scripts/${script.id}`, patch: { title: 'hacked' } },
      { path: `/calendar/${post.id}`, patch: { title: 'hacked' } },
      { path: `/products/${product.id}`, patch: { name: 'hacked' } },
      { path: `/analytics/${snapshot.id}`, patch: { views: 99 } },
    ]
    for (const item of foreign) {
      expect((await raw('GET', item.path, tokenB)).status).toBe(404)
      expect((await raw('PATCH', item.path, tokenB, item.patch)).status).toBe(404)
      expect((await raw('DELETE', item.path, tokenB)).status).toBe(404)
    }

    const ideasB = (await json('GET', '/ideas', tokenB)) as Page<{ id: string }>
    expect(ideasB.data.some((row) => row.id === idea.id)).toBe(false)
  })

  it('manages script scenes and blocks cross-script / cross-user access', async () => {
    const scriptA = await json('POST', '/scripts', tokenA, {
      title: 'scene-parent',
      scenes: [
        { narration: 'one', duration: 3 },
        { narration: 'two', duration: 4 },
      ],
    })
    expect(scriptA.scenes).toHaveLength(2)
    const scene1 = scriptA.scenes[0]
    const scene2 = scriptA.scenes[1]

    const listed = (await json('GET', `/scripts/${scriptA.id}/scenes`, tokenA)) as Page<{ id: string }>
    expect(listed.data).toHaveLength(2)

    const added = await json('POST', `/scripts/${scriptA.id}/scenes`, tokenA, {
      narration: 'three',
      duration: 5,
    })
    expect(added.sceneOrder).toBe(3)

    const updated = await json('PATCH', `/scripts/${scriptA.id}/scenes/${added.id}`, tokenA, {
      narration: 'three-updated',
    })
    expect(updated.narration).toBe('three-updated')

    const reordered = (await json('POST', `/scripts/${scriptA.id}/scenes/reorder`, tokenA, {
      sceneIds: [added.id, scene2.id, scene1.id],
    })) as { id: string; sceneOrder: number }[]
    expect(reordered.map((row) => row.id)).toEqual([added.id, scene2.id, scene1.id])
    expect(reordered.map((row) => row.sceneOrder)).toEqual([1, 2, 3])

    const otherScript = await json('POST', '/scripts', tokenA, { title: 'other-script' })
    const cross = await raw('GET', `/scripts/${otherScript.id}/scenes/${scene1.id}`, tokenA)
    expect(cross.status).toBe(404)

    expect((await raw('GET', `/scripts/${scriptA.id}/scenes`, tokenB)).status).toBe(404)
    expect((await raw('POST', `/scripts/${scriptA.id}/scenes`, tokenB, { narration: 'nope' })).status).toBe(404)
    expect((await raw('PATCH', `/scripts/${scriptA.id}/scenes/${scene1.id}`, tokenB, { narration: 'nope' })).status).toBe(
      404,
    )
    expect((await raw('DELETE', `/scripts/${scriptA.id}/scenes/${scene1.id}`, tokenB)).status).toBe(404)

    const removed = await json('DELETE', `/scripts/${scriptA.id}/scenes/${added.id}`, tokenA)
    expect(removed.ok).toBe(true)
  })

  it('enforces ProductPost ownership on both product and content post', async () => {
    const productA = await json('POST', '/products', tokenA, {
      name: 'link-product-A',
      category: ProductCategory.LURE,
    })
    const postA = await json('POST', '/calendar', tokenA, {
      title: 'link-post-A',
      platform: PostPlatform.YOUTUBE_SHORTS,
    })
    const productB = await json('POST', '/products', tokenB, {
      name: 'link-product-B',
      category: ProductCategory.BAIT,
    })
    const postB = await json('POST', '/calendar', tokenB, {
      title: 'link-post-B',
      platform: PostPlatform.FACEBOOK_REELS,
    })

    const link = await json('POST', '/product-posts', tokenA, {
      productId: productA.id,
      contentPostId: postA.id,
    })
    expect(link.productId).toBe(productA.id)

    const listed = (await json('GET', '/product-posts', tokenA)) as Page<{ id: string }>
    expect(listed.data.some((row) => row.id === link.id)).toBe(true)

    const listedB = (await json('GET', '/product-posts', tokenB)) as Page<{ id: string }>
    expect(listedB.data.some((row) => row.id === link.id)).toBe(false)

    expect((await raw('GET', `/product-posts/${link.id}`, tokenB)).status).toBe(404)
    expect((await raw('PATCH', `/product-posts/${link.id}`, tokenB, { productId: productB.id })).status).toBe(404)
    expect((await raw('DELETE', `/product-posts/${link.id}`, tokenB)).status).toBe(404)

    expect(
      (await raw('POST', '/product-posts', tokenB, { productId: productA.id, contentPostId: postB.id })).status,
    ).toBe(400)
    expect(
      (await raw('POST', '/product-posts', tokenB, { productId: productB.id, contentPostId: postA.id })).status,
    ).toBe(400)

    const patched = await json('PATCH', `/product-posts/${link.id}`, tokenA, {
      productId: productA.id,
      contentPostId: postA.id,
    })
    expect(patched.id).toBe(link.id)
    const deleted = await json('DELETE', `/product-posts/${link.id}`, tokenA)
    expect(deleted.ok).toBe(true)
  })

  it("dashboard aggregates only the current user's data", async () => {
    await json('POST', '/ideas', tokenA, {
      title: 'dash-A',
      category: IdeaCategory.PRODUCT_PROMOTION,
    })
    const postA = await json('POST', '/calendar', tokenA, {
      title: 'dash-post-A',
      platform: PostPlatform.TIKTOK,
    })
    await json('POST', '/analytics', tokenA, {
      contentPostId: postA.id,
      views: 50,
      likes: 7,
      revenue: 1000,
    })
    await json('POST', '/ideas', tokenB, {
      title: 'dash-B',
      category: IdeaCategory.FISH_SPECIES,
    })

    const dashA = await json('GET', '/dashboard', tokenA)
    const dashB = await json('GET', '/dashboard', tokenB)

    expect(dashA.totalIdeas).toBeGreaterThanOrEqual(1)
    expect(dashB.totalIdeas).toBeGreaterThanOrEqual(1)
    expect(dashA.totalIdeas).not.toBe(dashA.totalIdeas + dashB.totalIdeas)
    expect(dashA.totalViews).toBeGreaterThanOrEqual(50)
    expect(dashB.totalViews).toBe(0)
    expect(dashA.ideasByCategory.PRODUCT_PROMOTION).toBeGreaterThanOrEqual(1)
    expect(dashB.ideasByCategory.PRODUCT_PROMOTION ?? 0).toBe(0)
    expect(Array.isArray(dashA.analyticsByDay)).toBe(true)
    expect(dashA.analyticsByDay).toHaveLength(14)
    expect(
      dashA.analyticsByDay.reduce(
        (sum: number, row: { views: number | null }) => sum + (row.views ?? 0),
        0,
      ),
    ).toBeGreaterThanOrEqual(50)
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
