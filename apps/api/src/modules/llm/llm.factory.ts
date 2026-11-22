import { FakeLlmAdapter } from './fake-llm.adapter'
import { GeminiLlmAdapter } from './gemini.adapter'
import { llmProvider, type LlmAdapter, type LlmDraftInput } from './llm.types'

export function createLlmAdapter(providerRaw = llmProvider()): LlmAdapter {
  const provider = (providerRaw || 'gemini').trim().toLowerCase()
  if (provider === 'fake') return new FakeLlmAdapter()
  if (provider === 'gemini') return new GeminiLlmAdapter()
  throw new Error(`LLM_PROVIDER không hỗ trợ: ${provider}. Dùng fake hoặc gemini.`)
}

export class ConfigLlmAdapter implements LlmAdapter {
  generateDraft(input: LlmDraftInput) {
    return createLlmAdapter().generateDraft(input)
  }
}
