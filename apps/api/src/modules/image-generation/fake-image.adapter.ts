import {
  DEFAULT_IMAGE_HEIGHT,
  DEFAULT_IMAGE_WIDTH,
  type ImageGenerateInput,
  type ImageGenerateOutput,
  type ImageGenerationAdapter,
} from './image.types'
import { createFakePng } from './png-writer'

export class FakeImageAdapter implements ImageGenerationAdapter {
  async generate(input: ImageGenerateInput): Promise<ImageGenerateOutput> {
    const fail = process.env.FAKE_IMAGE_FAIL
    if (fail === 'disk_error') {
      throw new Error('Fake image: lỗi ghi file (mô phỏng).')
    }
    if (fail === 'upstream') {
      throw new Error('Fake image: provider không khả dụng (mô phỏng).')
    }

    const width = input.width ?? DEFAULT_IMAGE_WIDTH
    const height = input.height ?? DEFAULT_IMAGE_HEIGHT
    if (width < 64 || height < 64 || width > 4096 || height > 4096) {
      throw new Error('Kích thước ảnh không hợp lệ.')
    }

    const prompt = input.prompt.trim() || 'fishing scene'
    const seed = `${prompt}::v${input.variant ?? 0}`
    await new Promise((resolve) => setTimeout(resolve, 15))
    const buffer = createFakePng(width, height, seed)
    return { buffer, mimeType: 'image/png', width, height }
  }
}