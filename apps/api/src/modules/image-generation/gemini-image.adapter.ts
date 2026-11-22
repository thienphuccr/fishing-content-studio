import { ApiError } from '@google/genai'
import { rasterToPortraitPng } from './image-postprocess'
import {
  DEFAULT_IMAGE_HEIGHT,
  DEFAULT_IMAGE_WIDTH,
  imageTimeoutMs,
  type ImageGenerateInput,
  type ImageGenerateOutput,
  type ImageGenerationAdapter,
} from './image.types'
import { geminiImageApiKey, geminiImageModel } from './scene-image-providers'

export type GeminiImageGenerateResult = {
  bytes: Buffer
  mimeType: string
}

export type GeminiImageClient = {
  generate(input: { prompt: string; model: string; signal?: AbortSignal }): Promise<GeminiImageGenerateResult>
}

function decodeImageBytes(value: string) {
  const trimmed = value.replace(/^data:image\/\w+;base64,/, '').trim()
  return Buffer.from(trimmed, 'base64')
}

export function extractGeminiGeneratedImageBytes(response: {
  generatedImages?: Array<{ image?: { imageBytes?: string; mimeType?: string } | null } | null>
}): GeminiImageGenerateResult {
  const row = response.generatedImages?.find((item) => item?.image?.imageBytes)
  const imageBytes = row?.image?.imageBytes
  if (!imageBytes || imageBytes.length < 32) {
    throw new Error('Gemini Image không trả ảnh (imageBytes).')
  }
  const bytes = decodeImageBytes(imageBytes)
  if (bytes.length < 32) throw new Error('Gemini Image bytes không hợp lệ.')
  const mime = row?.image?.mimeType?.includes('png') ? 'image/png' : 'image/jpeg'
  return { bytes, mimeType: mime }
}

function createDefaultClient(): GeminiImageClient {
  return {
    async generate({ prompt, model, signal }) {
      const key = geminiImageApiKey()
      if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini Image.')
      const sdk = await import('@google/genai')
      const ai = new sdk.GoogleGenAI({
        apiKey: key,
        httpOptions: { retryOptions: { attempts: 1 } },
      })
      const response = await ai.models.generateImages({
        model,
        prompt,
        config: {
          numberOfImages: 1,
          includeRaiReason: false,
          aspectRatio: '9:16',
        },
      })
      signal?.throwIfAborted()
      return extractGeminiGeneratedImageBytes(response)
    },
  }
}

export class GeminiImageAdapter implements ImageGenerationAdapter {
  constructor(private readonly client?: GeminiImageClient) {}

  async generate(input: ImageGenerateInput): Promise<ImageGenerateOutput> {
    if (!this.client && process.env.VITEST && process.env.GEMINI_ALLOW_IMAGE !== '1') {
      throw new Error('Không gọi Gemini Image trong automated tests.')
    }

    const prompt = input.prompt.trim()
    if (!prompt) throw new Error('Prompt tạo ảnh trống.')

    const model = geminiImageModel()
    if (!model || model === 'off' || model === 'disabled') {
      throw new Error('Thiếu GEMINI_IMAGE_MODEL. Không gọi Gemini Image.')
    }

    const client = this.client ?? createDefaultClient()
    let raw: GeminiImageGenerateResult
    try {
      raw = await client.generate({
        prompt,
        model,
        signal: AbortSignal.timeout(imageTimeoutMs()),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (error instanceof ApiError) throw error
      if (/aborted|timeout/i.test(message)) {
        throw new Error(`Gemini Image quá thời gian (${imageTimeoutMs()}ms).`)
      }
      throw new Error(message)
    }

    const ext = raw.mimeType.includes('png') ? '.png' : '.jpg'
    const png = await rasterToPortraitPng(
      raw.bytes,
      ext,
      input.width ?? DEFAULT_IMAGE_WIDTH,
      input.height ?? DEFAULT_IMAGE_HEIGHT,
      imageTimeoutMs(),
      { portraitScaleOnly: true },
    )

    if (png.length < 32) throw new Error('Gemini Image không tạo được PNG dùng được.')

    return {
      buffer: png,
      mimeType: 'image/png',
      width: input.width ?? DEFAULT_IMAGE_WIDTH,
      height: input.height ?? DEFAULT_IMAGE_HEIGHT,
    }
  }
}