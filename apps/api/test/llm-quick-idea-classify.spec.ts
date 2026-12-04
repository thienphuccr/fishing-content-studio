import { IdeaCategory } from '@prisma/client'
import { parseContentPillarFromNotes } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { parseQuickIdeaClassify } from '../src/modules/llm/llm-quick-idea-classify'

const DEEP_SEA_TITLE = 'Kỹ thuật câu ngâm biển sâu 100–150 m'

describe('parseQuickIdeaClassify', () => {
  it('chấp nhận pillar hợp lệ khi Gemini để trống text (partial JSON)', () => {
    const attempt = parseQuickIdeaClassify(
      {
        pillar: 'FISHING',
        suggestedCategory: 'FISHING_TIPS',
        contentGoal: 'knowledge',
        targetAudience: '',
        contentAngle: '',
        description: '',
      },
      DEEP_SEA_TITLE,
    )
    expect(attempt.reason).toBe('ok')
    expect(attempt.classified?.pillar).toBe('FISHING')
    expect(attempt.classified?.category).toBe(IdeaCategory.FISHING_TIPS)
    expect(attempt.classified?.description.length).toBeGreaterThan(10)
    expect(attempt.classified?.targetAudience.length).toBeGreaterThan(5)
  })

  it('phân loại tiêu đề câu ngâm biển khi chỉ có pillar từ AI', () => {
    const attempt = parseQuickIdeaClassify(
      { pillar: 'FISHING', suggestedCategory: 'FISHING_TIPS' },
      DEEP_SEA_TITLE,
    )
    expect(attempt.reason).toBe('ok')
    const notes = `contentPillar=${attempt.classified!.pillar}`
    expect(parseContentPillarFromNotes(notes)).toBe('FISHING')
  })
})