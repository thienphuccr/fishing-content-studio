import { CloudflareImageAdapter } from './cloudflare-image.adapter'
import { FakeImageAdapter } from './fake-image.adapter'
import { imageProvider, type ImageGenerationAdapter } from './image.types'

export function createImageAdapter(providerRaw = imageProvider()): ImageGenerationAdapter {
  const provider = (providerRaw || 'fake').trim().toLowerCase()
  if (provider === 'fake') return new FakeImageAdapter()
  if (provider === 'cloudflare') return new CloudflareImageAdapter()
  throw new Error(`IMAGE_PROVIDER không hỗ trợ: ${provider}. Chọn fake hoặc cloudflare.`)
}

export class ConfigImageAdapter implements ImageGenerationAdapter {
  generate(input: Parameters<ImageGenerationAdapter['generate']>[0]) {
    return createImageAdapter().generate(input)
  }
}