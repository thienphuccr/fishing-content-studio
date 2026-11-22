import { describe, expect, it } from 'vitest'
import { filterIdeaSuggestionsByQuality, ideaSuggestionQualityError } from '../src/modules/llm/llm-idea-quality'

const base = {
  title: 'Vì sao chì trôi khi câu đáy dòng mạnh?',
  hook: 'Dòng xiết mà chì vẫn trôi — thử xem setup.',
  contentAngle: 'Giải thích lực cản chì và dây khi dòng đổi hướng.',
  targetAudience: 'Cần thủ câu đáy biển',
  appealReason: 'Lỗi setup phổ biến, sửa nhanh trước khi thả.',
  pillar: 'FISHING',
  suggestedCategory: 'FISHING_TIPS',
}

describe('idea quality (5.8.9)', () => {
  it('accepts a specific fishing idea', () => {
    expect(ideaSuggestionQualityError(base)).toBeNull()
  })

  it('rejects generic title patterns', () => {
    expect(ideaSuggestionQualityError({ ...base, title: 'Mẹo câu cá' })).toMatch(/chung/)
  })

  it('rejects numbered listicle titles', () => {
    expect(ideaSuggestionQualityError({ ...base, title: '3 mẹo chọn chì sông' })).toMatch(/danh sách/)
  })

  it('rejects pillar/category mismatch', () => {
    expect(
      ideaSuggestionQualityError({ ...base, pillar: 'FISHING_GEAR', suggestedCategory: 'FISHING_TIPS' }),
    ).toMatch(/suggestedCategory/)
  })

  it('rejects series wording', () => {
    expect(ideaSuggestionQualityError({ ...base, title: 'Câu đêm — phần 2' })).toMatch(/series/)
  })

  it('filter keeps valid fake-style rows', () => {
    const { kept } = filterIdeaSuggestionsByQuality([base])
    expect(kept).toHaveLength(1)
  })

  it('accepts a reasonably long Vietnamese hook under soft max', () => {
    const hook =
      'Khi dòng xiết, nhiều anh em vẫn trôi chì — có thể do diện tích chì và dây bow quá lớn.'
    expect(hook.length).toBeLessThanOrEqual(100)
    expect(ideaSuggestionQualityError({ ...base, hook })).toBeNull()
  })

  it('keeps distinct professional angles under same pillar', () => {
    const a = {
      ...base,
      title: 'Dây PE mòn chỗ nào cần đổi?',
      contentAngle: 'Kiểm tra điểm cáu và mốc nút trước khi đứt.',
      pillar: 'FISHING_GEAR',
      suggestedCategory: 'GEAR_REVIEW',
    }
    const b = {
      ...base,
      title: 'Chọn số máy khi câu đáy biển',
      contentAngle: 'Cân giữa tốc thu dây và lực kéo khi sóng lớn.',
      pillar: 'FISHING_GEAR',
      suggestedCategory: 'GEAR_REVIEW',
    }
    const { kept } = filterIdeaSuggestionsByQuality([a, b])
    expect(kept).toHaveLength(2)
  })
})