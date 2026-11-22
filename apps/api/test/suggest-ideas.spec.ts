import { describe, expect, it } from 'vitest'
import { FakeLlmAdapter } from '../src/modules/llm/fake-llm.adapter'
import { parseIdeaSuggestions } from '../src/modules/llm/llm-schema'

describe('POST ideas suggest (5.6 fake)', () => {
  it('returns pillar-aware suggestions without duplicates', async () => {
    const raw = await new FakeLlmAdapter().suggestIdeas({
      count: 3,
      pillars: ['FISH_FARMING'],
      existingTitles: ['Cho ăn đúng nhịp buổi sáng ở ao bà ba'],
    })
    const rows = parseIdeaSuggestions(raw)
    expect(rows.length).toBe(3)
    expect(rows.every((r) => r.pillar === 'FISH_FARMING')).toBe(true)
    expect(rows[0].title).toBeTruthy()
    expect(rows[0].appealReason).toBeTruthy()
  })
})