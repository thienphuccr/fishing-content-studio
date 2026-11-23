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
  private adapter() {
    return createLlmAdapter()
  }

  generateDraft(input: LlmDraftInput) {
    return this.adapter().generateDraft(input)
  }

  suggestIdeas(input: import('./llm.types').SuggestIdeasInput) {
    return this.adapter().suggestIdeas(input)
  }

  fetchDraftPayload(input: LlmDraftInput) {
    return this.adapter().fetchDraftPayload(input)
  }
}
