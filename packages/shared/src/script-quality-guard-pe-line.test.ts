import { describe, expect, it } from 'vitest'
import {
  peEightCastSuperiorityError,
  peFourAbrasionSuperiorityError,
  peLineAbsolutePerformanceError,
  peLineEnglishVisualMismatchError,
  peStrandCountDiameterConfusionError,
  validatePeLineDraftText,
} from './script-quality-guard-pe-line'

describe('script-quality-guard-pe-line', () => {
  it('flags absolute PE comparison without hedge', () => {
    expect(peLineAbsolutePerformanceError('PE 8 sợi luôn ném xa hơn PE 4', 'T')).toMatch(/tuyệt đối|điều kiện/)
    expect(peLineAbsolutePerformanceError('PE 8 sợi thường có thể ném xa hơn khi cùng cỡ', 'T')).toBeNull()
  })

  it('flags PE4 abrasion superiority over PE8', () => {
    expect(peFourAbrasionSuperiorityError('Bản 4 sợi chịu mài mòn tốt hơn 8 sợi', 'T')).toMatch(/mài mòn/)
    expect(
      peFourAbrasionSuperiorityError('Mài mòn phụ thuộc chất lượng dây 4 và 8 sợi', 'T'),
    ).toBeNull()
  })

  it('flags PE8 always casts farther', () => {
    expect(peEightCastSuperiorityError('8 sợi ném xa hơn 4 sợi chắc chắn', 'T')).toMatch(/ném/)
    expect(peEightCastSuperiorityError('8 sợi thường chạy khoen êm, có thể hỗ trợ ném xa', 'T')).toBeNull()
  })

  it('flags strand count vs diameter confusion', () => {
    expect(peStrandCountDiameterConfusionError('Dây 4 sợi có tiết diện lớn hơn', 'T')).toMatch(/cùng cỡ/)
    expect(
      peStrandCountDiameterConfusionError('Khi cùng cỡ, bề mặt 4 sợi thô hơn', 'T'),
    ).toBeNull()
  })

  it('allows hedged comparisons in validatePeLineDraftText', () => {
    expect(
      validatePeLineDraftText(
        'Dây 8 sợi thường chạy qua khoen êm hơn và có thể hỗ trợ ném xa.',
        'Cảnh 6',
      ),
    ).toBeNull()
  })

  it('detects English visual claiming larger 4-strand diameter', () => {
    const err = peLineEnglishVisualMismatchError(
      'Dây 4 sợi thường thô hơn khi cùng cỡ dây.',
      '4-strand PE with larger diameter than 8-strand',
      2,
    )
    expect(err).toBeTruthy()
    expect(String(err)).toMatch(/đường kính|tiết diện/)
  })
})