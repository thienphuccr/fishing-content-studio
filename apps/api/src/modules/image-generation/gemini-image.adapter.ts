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

type InlineDataPart = {
  inlineData?: { mimeType?: string; data?: string }
  text?: string
}

export type GeminiGenerateContentImageResponse = {
  candidates?: Array<{
    content?: { parts?: InlineDataPart[] }
    finishReason?: string
  }>
  promptFeedback?: { blockReason?: string }
}

function decodeImageBytes(value: string) {
  const trimmed = value.replace(/^data:image\/\w+;base64,/, '').trim()
  return Buffer.from(trimmed, 'base64')
}

/** Nano Banana / Gemini Image: ảnh nằm trong `generateContent` → `candidates[0].content.parts[].inlineData`. */
export function extractGeminiImageFromGenerateContent(response: GeminiGenerateContentImageResponse): GeminiImageGenerateResult {
  if (response.promptFeedback?.blockReason) {
    throw new Error(`Gemini Image bị chặn: ${response.promptFeedback.blockReason}.`)
  }
  const candidate = response.candidates?.[0]
  const parts = candidate?.content?.parts ?? []
  for (const part of parts) {
    const data = part.inlineData?.data
    if (!data || data.length < 32) continue
    const bytes = decodeImageBytes(data)
    if (bytes.length < 32) continue
    const mimeType = (part.inlineData?.mimeType || 'image/png').toLowerCase()
    const mime = mimeType.includes('png') ? 'image/png' : mimeType.includes('webp') ? 'image/webp' : 'image/jpeg'
    return { bytes, mimeType: mime }
  }
  const finish = candidate?.finishReason
  if (finish) {
    throw new Error(`Gemini Image không trả ảnh (finishReason: ${finish}).`)
  }
  throw new Error('Gemini Image không trả ảnh trong phản hồi generateContent.')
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
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '9:16' },
        },
      })
      signal?.throwIfAborted()
      return extractGeminiImageFromGenerateContent(response as GeminiGenerateContentImageResponse)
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

    const ext: '.jpg' | '.png' | '.webp' = raw.mimeType.includes('png')
      ? '.png'
      : raw.mimeType.includes('webp')
        ? '.webp'
        : '.jpg'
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