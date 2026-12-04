import { withGeminiTransientRetry } from '../llm/llm-gemini-retry'
import { llmTimeoutMs } from '../llm/llm.types'
import { buildImageQaVisionSystemInstruction, resolveContentBrand } from '@fcs/shared'
import { assertGeminiVisionModelConfigured, geminiVisionQaModel, mapGeminiVisionError } from './gemini-vision-config'

export { geminiVisionQaModel } from './gemini-vision-config'

export type VisionQaImagePart = {
  mimeType: string
  base64: string
}

export type VisionQaAnalyzeInput = {
  userPrompt: string
  image: VisionQaImagePart
  logo?: VisionQaImagePart
  episodeNumber?: number
}

export type VisionQaAnalyzeResult = {
  text: string
  modelId: string
  promptTokens: number
  completionTokens: number
}

export interface GeminiVisionQaClient {
  analyze(input: VisionQaAnalyzeInput): Promise<VisionQaAnalyzeResult>
}

export function imageQaTimeoutMs(): number {
  const raw = Number(process.env.GEMINI_VISION_TIMEOUT_MS)
  if (Number.isFinite(raw) && raw > 0) return raw
  return Math.min(llmTimeoutMs() + 15_000, 70_000)
}

function readUsage(response: unknown): { promptTokens: number; completionTokens: number } {
  const u = (response as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } })
    ?.usageMetadata
  return {
    promptTokens: Number(u?.promptTokenCount) || 0,
    completionTokens: Number(u?.candidatesTokenCount) || 0,
  }
}

function createDefaultVisionClient(): GeminiVisionQaClient {
  return {
    async analyze(input) {
      if (process.env.VITEST && process.env.GEMINI_ALLOW_VISION !== '1') {
        throw new Error('Không gọi Gemini Vision trong automated tests.')
      }
      const key = process.env.GEMINI_API_KEY?.trim()
      if (!key) throw new Error('Thiếu GEMINI_API_KEY.')

      const model = assertGeminiVisionModelConfigured()
      const sdk = await import('@google/genai')
      const ai = new sdk.GoogleGenAI({
        apiKey: key,
        httpOptions: { retryOptions: { attempts: 1 } },
      })
      const timeoutMs = imageQaTimeoutMs()

      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
        { text: input.userPrompt },
        { inlineData: { mimeType: input.image.mimeType, data: input.image.base64 } },
      ]
      if (input.logo) {
        const channel = resolveContentBrand(input.episodeNumber).channelName
        parts.push({ text: `Logo thương hiệu ${channel} (reference):` })
        parts.push({ inlineData: { mimeType: input.logo.mimeType, data: input.logo.base64 } })
      }

      try {
        const raw = await withGeminiTransientRetry('gemini.vision_image_qa', async () => {
          const raced = await Promise.race([
            ai.models.generateContent({
              model,
              contents: [{ role: 'user', parts }],
              config: {
                temperature: 0.2,
                responseMimeType: 'application/json',
                systemInstruction: buildImageQaVisionSystemInstruction(input.episodeNumber),
              },
            }),
            new Promise<never>((_, reject) => {
              setTimeout(() => reject(new Error('Gemini Vision quá thời gian.')), timeoutMs)
            }),
          ])
          return raced
        })
        const text = raw.text?.trim()
        if (!text) throw new Error('Gemini Vision không trả JSON.')
        const usage = readUsage(raw)
        return { text, modelId: model, ...usage }
      } catch (error) {
        throw new Error(mapGeminiVisionError(error))
      }
    },
  }
}

export function createGeminiVisionQaClient(): GeminiVisionQaClient {
  return createDefaultVisionClient()
}