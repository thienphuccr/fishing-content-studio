import { CloudflareImageAdapter } from './cloudflare-image.adapter'
import { FakeImageAdapter } from './fake-image.adapter'
import { GeminiImageAdapter } from './gemini-image.adapter'
import { imageProvider, type ImageGenerationAdapter } from './image.types'
import type { SceneImageProvider } from './scene-image-providers'

export function createImageAdapter(providerRaw: SceneImageProvider | string = imageProvider()): ImageGenerationAdapter {
  const provider = (providerRaw || 'fake').trim().toLowerCase()
  if (provider === 'fake') return new FakeImageAdapter()
  if (provider === 'cloudflare') return new CloudflareImageAdapter()
  if (provider === 'gemini') return new GeminiImageAdapter()
  throw new Error(`IMAGE_PROVIDER không hỗ trợ: ${provider}. Chọn fake, cloudflare hoặc gemini.`)
}

export class ConfigImageAdapter implements ImageGenerationAdapter {
  generate(input: Parameters<ImageGenerationAdapter['generate']>[0]) {
    return createImageAdapter().generate(input)
  }
}