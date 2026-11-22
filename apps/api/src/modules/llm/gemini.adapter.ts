import { geminiModel, llmTimeoutMs, type LlmAdapter, type LlmDraftInput } from './llm.types'
import { buildScriptDraftPrompt } from './llm.prompt'

export class GeminiLlmAdapter implements LlmAdapter {
  async generateDraft(input: LlmDraftInput): Promise<unknown> {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) {
      throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    }
    if (process.env.VITEST && process.env.LLM_ALLOW_GEMINI !== '1') {
      throw new Error('Không gọi Gemini trong automated tests.')
    }
    const model = geminiModel()
    const prompt = buildScriptDraftPrompt(input)
    const sdk = await import('@google/genai')
    const ai = new sdk.GoogleGenAI({ apiKey: key })
    const timeoutMs = llmTimeoutMs()
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.6,
          responseMimeType: 'application/json',
        },
      }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Gemini quá thời gian.')), timeoutMs)
      }),
    ])
    const text = response.text?.trim()
    if (!text) {
      throw new Error('Gemini không trả nội dung.')
    }
    try {
      return JSON.parse(stripFence(text)) as unknown
    } catch {
      throw new Error('Gemini trả JSON không hợp lệ.')
    }
  }
}

function stripFence(text: string) {
  const trimmed = text.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
}
