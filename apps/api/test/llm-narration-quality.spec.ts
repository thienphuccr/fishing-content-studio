import { describe, expect, it } from 'vitest'
import {
  isNarrationFillerPattern,
  narrationSceneQualityError,
  validateDraftNarrationQuality,
} from '../src/modules/llm/llm-narration-quality'

describe('narration quality (5.8.6)', () => {
  it('flags known filler patterns', () => {
    expect(isNarrationFillerPattern('Giữ nhịp thở đều khi cầm cần.')).toBe(true)
    expect(isNarrationFillerPattern('Góc 3: thử lại một lần nữa.')).toBe(true)
    expect(isNarrationFillerPattern('Đêm nay thử nhịp chậm ven bờ ao.')).toBe(false)
  })

  it('requires first scene to reflect hook', () => {
    const err = narrationSceneQualityError('Hoàn toàn khác chủ đề.', 0, 'Mở đầu về mồi đêm ven ao')
    expect(err).toMatch(/hook/)
  })

  it('accepts valid short narration', () => {
    expect(narrationSceneQualityError('Mồi tối cần tươi hơn.', 1)).toBeNull()
  })

  it('validateDraftNarrationQuality passes clean fake-style draft', () => {
    expect(() =>
      validateDraftNarrationQuality({
        hook: 'Đêm nay thử nhịp chậm ven bờ.',
        scenes: [
          { narration: 'Đêm nay thử nhịp chậm ven bờ, xem nước trước khi thả.' },
          { narration: 'Cho từng ít, quan sát bọt — đừng ném một lúc quá nhiều.' },
        ],
      }),
    ).not.toThrow()
  })
})