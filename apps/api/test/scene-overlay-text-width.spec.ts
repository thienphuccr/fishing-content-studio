import { describe, expect, it } from 'vitest'
import { estimateDrawtextWidthPx } from '../src/modules/image-generation/scene-overlay-text-width'

describe('scene overlay text width', () => {
  it('Vietnamese diacritics estimate wider than ASCII-only of same length', () => {
    const vi = estimateDrawtextWidthPx('Đổi chỗ câu cá', 34)
    const en = estimateDrawtextWidthPx('abc de fg', 34)
    expect(vi).toBeGreaterThan(en)
  })
})