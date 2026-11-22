import { apiClient } from '@/lib/api'

export type LlmConfig = {
  provider: 'fake' | 'gemini'
  providerLabel: string
  model: string | null
  timeoutMs: number
}

export async function getLlmConfig() {
  const { data } = await apiClient.get<LlmConfig>('/llm/config')
  return data
}