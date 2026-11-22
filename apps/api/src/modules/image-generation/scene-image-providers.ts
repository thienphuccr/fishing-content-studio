import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { imageProvider } from './image.types'

export type SceneImageProvider = 'fake' | 'cloudflare' | 'gemini'

/** Model Nano Banana khuyến nghị khi key hỗ trợ generateContent + IMAGE (không Imagen). */
export const RECOMMENDED_GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image'

const PROVIDER_ALIASES: Record<string, SceneImageProvider> = {
  fake: 'fake',
  cloudflare: 'cloudflare',
  flux: 'cloudflare',
  'flux-schnell': 'cloudflare',
  gemini: 'gemini',
  'gemini-image': 'gemini',
}

export function normalizeSceneImageProvider(raw?: string | null): SceneImageProvider | null {
  const key = (raw ?? '').trim().toLowerCase()
  if (!key) return null
  return PROVIDER_ALIASES[key] ?? null
}

export function geminiImageModel(): string {
  return (process.env.GEMINI_IMAGE_MODEL ?? '').trim()
}

export function geminiImageApiKey(): string {
  return (process.env.GEMINI_API_KEY ?? '').trim()
}

export function cloudflareImageConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim())
}

export function geminiImageConfigured(): boolean {
  const model = geminiImageModel()
  if (!model || model === 'off' || model === 'disabled') return false
  return Boolean(geminiImageApiKey())
}

export function defaultSceneImageProvider(): SceneImageProvider {
  if (imageProvider() === 'fake') return 'fake'
  if (geminiImageConfigured()) return 'gemini'
  if (imageProvider() === 'cloudflare' && cloudflareImageConfigured()) return 'cloudflare'
  if (cloudflareImageConfigured()) return 'cloudflare'
  return 'fake'
}

export function resolveSceneImageProvider(requested?: string | null): SceneImageProvider {
  if (imageProvider() === 'fake' || (process.env.VITEST && process.env.CLOUDFLARE_ALLOW_IMAGE !== '1' && process.env.GEMINI_ALLOW_IMAGE !== '1')) {
    return 'fake'
  }

  const normalized = normalizeSceneImageProvider(requested)
  const choice = normalized ?? defaultSceneImageProvider()

  if (choice === 'gemini') {
    if (!geminiImageConfigured()) {
      throw new BadRequestException(
        'Gemini Image chưa sẵn sàng. Cấu hình GEMINI_API_KEY và GEMINI_IMAGE_MODEL (model đã xác minh trên tài khoản của bạn).',
      )
    }
    return 'gemini'
  }

  if (choice === 'cloudflare') {
    if (!cloudflareImageConfigured()) {
      throw new ServiceUnavailableException(
        'Cloudflare Flux chưa sẵn sàng. Kiểm tra CLOUDFLARE_ACCOUNT_ID và CLOUDFLARE_API_TOKEN.',
      )
    }
    return 'cloudflare'
  }

  return 'fake'
}

export function storedProviderLabel(provider: SceneImageProvider, model?: string): string {
  if (provider === 'gemini' && model) return `gemini:${model}`
  return provider
}

export function imageGenerationConfigForClient() {
  const env = imageProvider()
  return {
    defaultProvider: defaultSceneImageProvider(),
    envImageProvider: env,
    gemini: {
      available: geminiImageConfigured(),
      model: geminiImageConfigured() ? geminiImageModel() : null,
      recommendedModel: RECOMMENDED_GEMINI_IMAGE_MODEL,
      api: 'generateContent',
    },
    cloudflare: {
      available: cloudflareImageConfigured(),
      model: '@cf/black-forest-labs/flux-1-schnell',
    },
    fake: {
      available: env === 'fake',
    },
  }
}