import { describe, expect, it } from 'vitest'
import { extractGeminiGeneratedImageBytes } from '../src/modules/image-generation/gemini-image.adapter'
import { GeminiImageAdapter } from '../src/modules/image-generation/gemini-image.adapter'
import { createFakePng } from '../src/modules/image-generation/png-writer'

describe('GeminiImageAdapter', () => {
  it('extracts image bytes from generateImages response', () => {
    const png = createFakePng(80, 140, 'gemini-test')
    const b64 = png.toString('base64')
    const result = extractGeminiGeneratedImageBytes({
      generatedImages: [{ image: { imageBytes: b64, mimeType: 'image/png' } }],
    })
    expect(result.bytes.length).toBeGreaterThan(100)
    expect(result.mimeType).toBe('image/png')
  })

  it('blocks live Gemini in vitest without GEMINI_ALLOW_IMAGE', async () => {
    const prevAllow = process.env.GEMINI_ALLOW_IMAGE
    delete process.env.GEMINI_ALLOW_IMAGE
    process.env.GEMINI_IMAGE_MODEL = 'imagen-4.0-fast-generate-001'
    process.env.GEMINI_API_KEY = 'test-key'
    const adapter = new GeminiImageAdapter()
    try {
      await expect(adapter.generate({ prompt: 'a pond scene with enough prompt length for tests', variant: 0 })).rejects.toThrow(
        /automated tests/i,
      )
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
    process.env.GEMINI_IMAGE_MODEL = 'imagen-4.0-fast-generate-001'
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