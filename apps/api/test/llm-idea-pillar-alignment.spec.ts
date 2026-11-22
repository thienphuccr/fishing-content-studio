import { describe, expect, it } from 'vitest'
import {
  filterIdeaSuggestionsByQuality,
  ideaSuggestionQualityError,
} from '../src/modules/llm/llm-idea-quality'
import { ideaPillarContentAlignmentError } from '../src/modules/llm/llm-idea-pillar-alignment'
import { runIdeaSuggestPipeline } from '../src/modules/llm/llm-idea-suggest-pipeline'
import type { IdeaSuggestionDto } from '../src/modules/llm/llm.types'
import { buildSuggestIdeasPrompt } from '../src/modules/llm/llm.prompt'

const spoolMislabeled: IdeaSuggestionDto = {
  title: 'Vì sao dây trục câu lăng xê hay bị xoắn tít sau vài lần ném?',
  hook: 'Ném vài phát dây cuốn — đừng vội đổi máy.',
  contentAngle: 'Kiểm tra trục và cách thả trước khi kết luận máy hỏng.',
  targetAudience: 'Cần thủ dùng máy câu spinning',
  appealReason: 'Lỗi setup hay gặp trước khi sửa đồ.',
  pillar: 'FISH_CARE',
  suggestedCategory: 'FISHING_KNOWLEDGE',
}

const validFishCare: IdeaSuggestionDto = {
  title: 'Cá bơi chậm buổi sáng — xem nước trước khi can thiệp',
  hook: 'Thấy cá lờ đừng vội thuốc — soi mặt nước trước.',
  contentAngle: 'Quan sát hành vi, mặt nước bể và lọc.',
  targetAudience: 'Người nuôi cá cảnh mới',
  appealReason: 'Tránh can thiệp mù.',
  pillar: 'FISH_CARE',
  suggestedCategory: 'FISHING_KNOWLEDGE',
}

describe('idea pillar alignment', () => {
  it('rejects fishing reel spool topic under FISH_CARE when user selected Chăm sóc cá', () => {
    expect(ideaPillarContentAlignmentError(spoolMislabeled, ['FISH_CARE'])).toMatch(/Thiết bị|Câu cá/)
    const err = ideaSuggestionQualityError(spoolMislabeled, { allowedPillars: ['FISH_CARE'] })
    expect(err).toMatch(/khớp|phạm vi|Thiết bị/)
  })

  it('accepts genuine fish care idea', () => {
    expect(ideaPillarContentAlignmentError(validFishCare, ['FISH_CARE'])).toBeNull()
    expect(ideaSuggestionQualityError(validFishCare, { allowedPillars: ['FISH_CARE'] })).toBeNull()
  })

  it('rejects wrong pillar field when user constrained', () => {
    const wrongPillar = { ...spoolMislabeled, pillar: 'FISHING' as const }
    expect(ideaPillarContentAlignmentError(wrongPillar, ['FISH_CARE'])).toMatch(/không thuộc nhóm/)
  })

  it('filters misaligned batch and reports shortfall', () => {
    const { kept, rejected } = filterIdeaSuggestionsByQuality(
      [spoolMislabeled, validFishCare, spoolMislabeled],
      { allowedPillars: ['FISH_CARE'] },
    )
    expect(kept).toHaveLength(1)
    expect(kept[0]!.title).toBe(validFishCare.title)
    expect(rejected.length).toBe(2)

    const { suggestions, meta } = runIdeaSuggestPipeline({
      raw: [spoolMislabeled, validFishCare],
      requested: 2,
      llmRequested: 2,
      allowedPillars: ['FISH_CARE'],
      existing: [],
    })
    expect(suggestions).toHaveLength(1)
    expect(meta.shortfall).toBe(1)
    expect(meta.message).toMatch(/Chỉ có/)
  })

  it('suggest prompt locks pillar when user selects FISH_CARE', () => {
    const prompt = buildSuggestIdeasPrompt({
      count: 3,
      generateCount: 5,
      pillars: ['FISH_CARE'],
      existingTitles: [],
    })
    expect(prompt).toContain('BẮT BUỘC là FISH_CARE')
    expect(prompt).toContain('trục/dây/máy câu không thuộc Chăm sóc cá')
    expect(prompt).toMatch(/pillar: một trong FISH_CARE/)
  })
})