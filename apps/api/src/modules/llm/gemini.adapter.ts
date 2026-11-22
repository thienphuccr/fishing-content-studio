import { geminiModel, llmTimeoutMs, type LlmAdapter, type LlmDraftInput, type SuggestIdeasInput } from './llm.types'
import { buildScriptDraftPrompt, buildSuggestIdeasPrompt } from './llm.prompt'
import { LLM_QUALITY_SYSTEM_PROMPT } from './llm-system-prompt'
import { parseIdeaSuggestions } from './llm-schema'

export class GeminiLlmAdapter implements LlmAdapter {
  async suggestIdeas(input: SuggestIdeasInput): Promise<unknown> {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    if (process.env.VITEST && process.env.LLM_ALLOW_GEMINI !== '1') {
      throw new Error('Không gọi Gemini trong automated tests.')
    }
    const prompt = buildSuggestIdeasPrompt(input)
    const text = await this.generateJsonText(prompt, { suggest: true })
    try {
      return parseIdeaSuggestions(JSON.parse(stripFence(text)))
    } catch {
      throw new Error('Gemini gợi ý ý tưởng không hợp lệ.')
    }
  }

  async generateDraft(input: LlmDraftInput): Promise<unknown> {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) {
      throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    }
    if (process.env.VITEST && process.env.LLM_ALLOW_GEMINI !== '1') {
      throw new Error('Không gọi Gemini trong automated tests.')
    }
    const prompt = buildScriptDraftPrompt(input)
    const text = await this.generateJsonText(prompt)
    try {
      return JSON.parse(stripFence(text)) as unknown
    } catch {
      throw new Error('Gemini trả JSON không hợp lệ.')
    }
  }

  private async generateJsonText(prompt: string, opts?: { suggest?: boolean }) {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    const model = geminiModel()
    const sdk = await import('@google/genai')
    const ai = new sdk.GoogleGenAI({
      apiKey: key,
      httpOptions: { retryOptions: { attempts: 1 } },
    })
    const timeoutMs = llmTimeoutMs()
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: opts?.suggest ? 0.68 : 0.55,
          responseMimeType: 'application/json',
          systemInstruction: LLM_QUALITY_SYSTEM_PROMPT,
        },
      }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Gemini quá thời gian.')), timeoutMs)
      }),
    ])
    const text = response.text?.trim()
    if (!text) throw new Error('Gemini không trả nội dung.')
    return text
  }
}

function stripFence(text: string) {
  const trimmed = text.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
}
