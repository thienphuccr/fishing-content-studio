import { describe, expect, it } from 'vitest'
import {
  extractGeminiImageFromGenerateContent,
  GeminiImageAdapter,
} from '../src/modules/image-generation/gemini-image.adapter'
import { createFakePng } from '../src/modules/image-generation/png-writer'

describe('GeminiImageAdapter (Nano Banana generateContent)', () => {
  it('extracts inlineData image from generateContent response', () => {
    const png = createFakePng(720, 1280, 'gemini-content')
    const b64 = png.toString('base64')
    const result = extractGeminiImageFromGenerateContent({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { mimeType: 'image/png', data: b64 } }],
          },
          finishReason: 'STOP',
        },
      ],
    })
    expect(result.bytes.length).toBeGreaterThan(100)
    expect(result.mimeType).toBe('image/png')
  })

  it('throws when response has no image parts', () => {
    expect(() =>
      extractGeminiImageFromGenerateContent({
        candidates: [{ content: { parts: [{ text: 'no image here' }] }, finishReason: 'STOP' }],
      }),
    ).toThrow(/không trả ảnh/)
  })

  it('throws when prompt blocked', () => {
    expect(() =>
      extractGeminiImageFromGenerateContent({
        promptFeedback: { blockReason: 'SAFETY' },
      }),
    ).toThrow(/bị chặn/)
  })

  it('maps jpeg mime from inlineData', () => {
    const fake = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Buffer.alloc(40, 1)])
    const result = extractGeminiImageFromGenerateContent({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { mimeType: 'image/jpeg', data: fake.toString('base64') } }],
          },
        },
      ],
    })
    expect(result.mimeType).toBe('image/jpeg')
  })

  it('blocks live Gemini in vitest without GEMINI_ALLOW_IMAGE', async () => {
    const prevAllow = process.env.GEMINI_ALLOW_IMAGE
    delete process.env.GEMINI_ALLOW_IMAGE
    process.env.GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image'
    process.env.GEMINI_API_KEY = 'test-key'
    const adapter = new GeminiImageAdapter()
    try {
      await expect(
        adapter.generate({ prompt: 'a pond scene with enough prompt length for tests', variant: 0 }),
      ).rejects.toThrow(/automated tests/i)
    } finally {
      if (prevAllow === undefined) delete process.env.GEMINI_ALLOW_IMAGE
      else process.env.GEMINI_ALLOW_IMAGE = prevAllow
      delete process.env.GEMINI_IMAGE_MODEL
      delete process.env.GEMINI_API_KEY
    }
  })

  it('uses injected client in vitest when allowed', async () => {
    const prevAllow = process.env.GEMINI_ALLOW_IMAGE
    process.env.GEMINI_ALLOW_IMAGE = '1'
    process.env.GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image'
    process.env.GEMINI_API_KEY = 'test-key'
    const adapter = new GeminiImageAdapter({
      generate: async () => ({ bytes: createFakePng(540, 960, 'allowed'), mimeType: 'image/png' }),
    })
    try {
      const out = await adapter.generate({ prompt: 'Test prompt for vitest with enough length for validation.', variant: 0 })
      expect(out.width).toBe(1080)
      expect(out.height).toBe(1920)
    } finally {
      if (prevAllow === undefined) delete process.env.GEMINI_ALLOW_IMAGE
      else process.env.GEMINI_ALLOW_IMAGE = prevAllow
      delete process.env.GEMINI_IMAGE_MODEL
      delete process.env.GEMINI_API_KEY
    }
  })
})