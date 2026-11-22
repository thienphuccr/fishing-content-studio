import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  CLOUDFLARE_FLUX_SCHNELL,
  CloudflareImageAdapter,
  buildCloudflareFluxSchnellRequestBody,
  buildCloudflareWorkersAiRunUrl,
  clampCloudflareFluxSteps,
  type CloudflareImageClient,
} from '../src/modules/image-generation/cloudflare-image.adapter'
import { createImageAdapter } from '../src/modules/image-generation/image.factory'
import { FakeImageAdapter } from '../src/modules/image-generation/fake-image.adapter'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { buildSceneImagePrompt } from '../src/modules/image-generation/scene-image-prompt'

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

describe('Cloudflare image adapter (5.5B, no network)', () => {
  const prevAccount = process.env.CLOUDFLARE_ACCOUNT_ID
  const prevToken = process.env.CLOUDFLARE_API_TOKEN

  afterEach(() => {
    if (prevAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID
    else process.env.CLOUDFLARE_ACCOUNT_ID = prevAccount
    if (prevToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN
    else process.env.CLOUDFLARE_API_TOKEN = prevToken
  })

  it('builds flux-1-schnell JSON body with prompt and steps only', () => {
    const body = buildCloudflareFluxSchnellRequestBody('  Đồng bùn buổi tối.  ', 4)
    expect(Object.keys(body).sort()).toEqual(['prompt', 'steps'])
    expect(body).not.toHaveProperty('seed')
    expect(body.prompt).toBe('Đồng bùn buổi tối.')
    expect(body.steps).toBe(4)
    expect(clampCloudflareFluxSteps(0)).toBeGreaterThanOrEqual(1)
    expect(clampCloudflareFluxSteps(99)).toBe(8)
  })

  it('builds the official Workers AI run URL without encoding model slashes', () => {
    const accountId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const url = buildCloudflareWorkersAiRunUrl(accountId)
    expect(url).toBe(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_FLUX_SCHNELL}`,
    )
    expect(url).toContain('@cf/black-forest-labs/flux-1-schnell')
    expect(url).not.toContain('%2F')
    expect(url).not.toContain(encodeURIComponent(CLOUDFLARE_FLUX_SCHNELL))
  })

  it('factory selects fake, cloudflare and gemini adapters', () => {
    expect(createImageAdapter('fake')).toBeInstanceOf(FakeImageAdapter)
    expect(createImageAdapter('cloudflare')).toBeInstanceOf(CloudflareImageAdapter)
    expect(createImageAdapter('gemini').constructor.name).toBe('GeminiImageAdapter')
    expect(() => createImageAdapter('unknown')).toThrow(/không hỗ trợ/)
  })

  it('builds cloudflare prompt from visualDescription with style guardrails', () => {
    const prompt = buildSceneImagePrompt(
      {
        visualDescription: 'Thuyền nhỏ trên đồng bùn lúc hoàng hôn.',
        narration: 'Lời thoại dài không nhét hết.',
        screenText: '',
        sceneOrder: 1,
      },
      'cloudflare',
    )
    expect(prompt).toContain('Thuyền nhỏ trên đồng bùn lúc hoàng hôn.')
    expect(prompt).toMatch(/Subject:/)
    expect(prompt).toMatch(/vertical 9:16/i)
    expect(prompt).toMatch(/No readable text/i)
    expect(prompt).not.toMatch(/Vietnamese freshwater fishing scene/i)
    expect(prompt.length).toBeLessThanOrEqual(2048)
  })

  it('rejects missing Cloudflare credentials', async () => {
    const prevVitest = process.env.VITEST
    delete process.env.VITEST
    delete process.env.CLOUDFLARE_ACCOUNT_ID
    delete process.env.CLOUDFLARE_API_TOKEN
    const adapter = new CloudflareImageAdapter()
    try {
      await expect(adapter.generate({ prompt: 'câu cá', variant: 0 })).rejects.toThrow(/Thiếu CLOUDFLARE/)
    } finally {
      if (prevVitest === undefined) delete process.env.VITEST
      else process.env.VITEST = prevVitest
    }
  })

  it('maps client failures without retry', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct'
    process.env.CLOUDFLARE_API_TOKEN = 'token'
    const client: CloudflareImageClient = {
      generate: async () => {
        throw new Error('HTTP 429 quota')
      },
    }
    const adapter = new CloudflareImageAdapter(client, async () => createFakePng(1080, 1920, 'x'))
    await expect(adapter.generate({ prompt: 'đồng bùn', variant: 1 })).rejects.toThrow(/Cloudflare Workers AI/)
  })

  it('normalizes mocked JPEG into PNG 1080x1920', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct'
    process.env.CLOUDFLARE_API_TOKEN = 'token'
    const png = createFakePng(1080, 1920, 'cf')
    const client: CloudflareImageClient = {
      generate: async (input) => {
        expect(input).not.toHaveProperty('seed')
        expect(input.prompt).toBeDefined()
        expect(input.steps).toBeDefined()
        expect(input.prompt).toBe('Mặt nước tĩnh.')
        expect(input.steps).toBeGreaterThan(0)
        expect(input.steps).toBeLessThanOrEqual(8)
        return { imageBase64: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64') }
      },
    }
    const adapter = new CloudflareImageAdapter(client, async () => png)
    const out = await adapter.generate({ prompt: 'Mặt nước tĩnh.', variant: 2 })
    expect(out.width).toBe(1080)
    expect(out.height).toBe(1920)
    expect(out.mimeType).toBe('image/png')
    expect(out.buffer.subarray(0, 8).equals(PNG_MAGIC)).toBe(true)
  })

  it('maps HTTP 400 with a safe message', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    process.env.CLOUDFLARE_API_TOKEN = 'token'
    const client: CloudflareImageClient = {
      generate: async () => {
        throw new Error('Cloudflare HTTP 400: No route for that URI Kiểm tra Account ID và model path.')
      },
    }
    const adapter = new CloudflareImageAdapter(client, async () => createFakePng(1080, 1920, 'x'))
    await expect(adapter.generate({ prompt: 'test', variant: 0 })).rejects.toThrow(/HTTP 400/)
  })

  it('rejects non-JPEG image bytes from provider', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct'
    process.env.CLOUDFLARE_API_TOKEN = 'token'
    const client: CloudflareImageClient = {
      generate: async () => ({ imageBase64: Buffer.from('plain-text').toString('base64') }),
    }
    const adapter = new CloudflareImageAdapter(client)
    await expect(adapter.generate({ prompt: 'test', variant: 0 })).rejects.toThrow(/JPEG/)
  })
})
