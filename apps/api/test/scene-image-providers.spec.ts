import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import {
  defaultSceneImageProvider,
  normalizeSceneImageProvider,
  resolveSceneImageProvider,
} from '../src/modules/image-generation/scene-image-providers'

describe('scene image providers', () => {
  const prev = {
    IMAGE_PROVIDER: process.env.IMAGE_PROVIDER,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_IMAGE_MODEL: process.env.GEMINI_IMAGE_MODEL,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    VITEST: process.env.VITEST,
  }

  afterEach(() => {
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  it('normalizes flux alias to cloudflare', () => {
    expect(normalizeSceneImageProvider('flux-schnell')).toBe('cloudflare')
    expect(normalizeSceneImageProvider('gemini-image')).toBe('gemini')
  })

  it('defaults to cloudflare when both cloud and gemini are configured', () => {
    process.env.IMAGE_PROVIDER = 'cloudflare'
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acc'
    process.env.CLOUDFLARE_API_TOKEN = 'tok'
    process.env.GEMINI_API_KEY = 'key'
    process.env.GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image'
    expect(defaultSceneImageProvider()).toBe('cloudflare')
  })

  it('defaults to gemini when only gemini is configured', () => {
    process.env.IMAGE_PROVIDER = 'cloudflare'
    delete process.env.CLOUDFLARE_ACCOUNT_ID
    delete process.env.CLOUDFLARE_API_TOKEN
    process.env.GEMINI_API_KEY = 'key'
    process.env.GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image'
    expect(defaultSceneImageProvider()).toBe('gemini')
  })

  it('honors explicit cloudflare in fake test env', () => {
    process.env.IMAGE_PROVIDER = 'fake'
    process.env.VITEST = 'true'
    expect(resolveSceneImageProvider('cloudflare')).toBe('fake')
  })

  it('fake env never calls real providers', () => {
    process.env.IMAGE_PROVIDER = 'fake'
    process.env.VITEST = 'true'
    expect(resolveSceneImageProvider('gemini')).toBe('fake')
    expect(resolveSceneImageProvider()).toBe('fake')
  })
})