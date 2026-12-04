import { ApiError } from '@google/genai'
import { describe, expect, it } from 'vitest'
import { runClassifyQuickIdeaTitle } from '../src/modules/llm/classify-quick-idea'
import { quickIdeaClassifyUserMessage } from '../src/modules/llm/llm-quick-idea-classify'
import type { LlmAdapter } from '../src/modules/llm/llm.types'

describe('runClassifyQuickIdeaTitle', () => {
  it('map lỗi Gemini upstream thành reason llm_upstream (không nhầm invalid_json)', async () => {
    const llm: Pick<LlmAdapter, 'classifyQuickIdeaTitle'> = {
      classifyQuickIdeaTitle: async () => {
        throw new ApiError({
          status: 503,
          message:
            'This model is currently experiencing high demand. Spikes in demand are usually temporary.',
        })
      },
    }
    const attempt = await runClassifyQuickIdeaTitle(llm as LlmAdapter, 'Kỹ thuật câu ngâm biển sâu 100–150 m')
    expect(attempt.classified).toBeNull()
    expect(attempt.reason).toBe('llm_upstream')
    expect(attempt.detail).toBe('http_503')
    expect(attempt.llmError).toBe(true)
  })

  it('thông báo 503 cho enrich UI', () => {
    expect(quickIdeaClassifyUserMessage('llm_upstream', 'http_503')).toBe(
      'Dịch vụ AI tạm thời không khả dụng. Vui lòng thử lại sau.',
    )
  })
})