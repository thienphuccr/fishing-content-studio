import { describe, expect, it } from 'vitest'
import { FakeLlmAdapter } from '../src/modules/llm/fake-llm.adapter'
import { suggestLlmGenerateCount } from '../src/modules/llm/llm-idea-suggest-batch'
import { runIdeaSuggestPipeline } from '../src/modules/llm/llm-idea-suggest-pipeline'
import type { IdeaSuggestionDto } from '../src/modules/llm/llm.types'

describe('idea suggest pipeline', () => {
  it('requests extra LLM items for count=5', () => {
    expect(suggestLlmGenerateCount(5)).toBe(8)
    expect(suggestLlmGenerateCount(1)).toBe(3)
  })

  it('returns up to requested count from fake LLM', async () => {
    const requested = 5
    const llmRequested = suggestLlmGenerateCount(requested)
    const raw = await new FakeLlmAdapter().suggestIdeas({
      count: requested,
      generateCount: llmRequested,
      existingTitles: [],
    })
    const { suggestions, meta } = runIdeaSuggestPipeline({
      raw,
      requested,
      llmRequested,
      existing: [],
    })
    expect(meta.parsedFromLlm).toBeGreaterThanOrEqual(requested)
    expect(suggestions.length).toBe(requested)
    expect(meta.shortfall).toBe(0)
  })

  it('drops semantically duplicate topics in batch', () => {
    const rows: IdeaSuggestionDto[] = [
      {
        title: 'Cá không ăn mồi khi trời nóng',
        hook: 'Trưa nắng cá lì',
        contentAngle: 'Giải thích nhiệt tầng mặt và nhịp thả giữa trưa',
        targetAudience: 'Cần thủ ao',
        appealReason: 'Lỗi nhịp hay gặp',
        pillar: 'FISHING',
        suggestedCategory: 'FISHING_TIPS',
      },
      {
        title: 'Vì sao giữa trưa cá ít cắn câu?',
        hook: 'Nắng gắt đừng vội thêm mồi',
        contentAngle: 'Quan sát oxy và hành vi cá khi nước ấm giữa trưa',
        targetAudience: 'Cần thủ sông',
        appealReason: 'Giảm thất vọng buổi trưa',
        pillar: 'FISHING',
        suggestedCategory: 'FISHING_TIPS',
      },
      {
        title: 'Dây PE mỏng có nên đổi sớm?',
        hook: 'Sợi cáu đừng chờ đứt',
        contentAngle: 'Dấu hiệu mòn và nút trước khi đứt cá lớn',
        targetAudience: 'Cần thủ PE',
        appealReason: 'Tránh mất cá vì đứt dây',
        pillar: 'FISHING_GEAR',
        suggestedCategory: 'GEAR_REVIEW',
      },
    ]
    const { suggestions, meta } = runIdeaSuggestPipeline({
      raw: rows,
      requested: 5,
      llmRequested: 5,
      existing: [],
    })
    expect(suggestions.length).toBe(2)
    expect(meta.rejectedSemanticDuplicate).toBeGreaterThanOrEqual(1)
    expect(meta.message).toMatch(/Chỉ có/)
  })
})