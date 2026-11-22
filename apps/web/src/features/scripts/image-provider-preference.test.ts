import { describe, expect, it } from 'vitest'
import { preferredSceneImageProvider, type ImageGenerationConfig } from './api'

const base: ImageGenerationConfig = {
  defaultProvider: 'gemini',
  envImageProvider: 'cloudflare',
  gemini: { available: true, model: 'gemini-3.1-flash-image' },
  cloudflare: { available: true, model: '@cf/black-forest-labs/flux-1-schnell' },
  fake: { available: false },
}

describe('preferredSceneImageProvider', () => {
  it('prefers cloudflare when both are available even if API defaultProvider is gemini', () => {
    expect(preferredSceneImageProvider(base)).toBe('cloudflare')
  })

  it('falls back to gemini when only gemini is available', () => {
    expect(
      preferredSceneImageProvider({
        ...base,
        cloudflare: { ...base.cloudflare, available: false },
      }),
    ).toBe('gemini')
  })
})