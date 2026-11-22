import { describe, expect, it } from 'vitest'
import { buildSceneTextOverlayCopy } from '../src/modules/image-generation/scene-image-text-content'

describe('scene image text overlay copy (5.8.19)', () => {
  it('prefers screenText for headline, not full narration', () => {
    const copy = buildSceneTextOverlayCopy({
      screenText: 'Trời nắng gắt, thử đổi chỗ câu',
      narration: 'Trời nắng gắt, thử đổi chỗ câu. Cá thường tìm vùng nước mát khi nắng.',
    })
    expect(copy.headline).toContain('đổi chỗ')
    expect(copy.headline.length).toBeLessThan(60)
    expect(copy.footer).toMatch(/nước mát|nắng/i)
  })

  it('highlights a Vietnamese keyword phrase', () => {
    const copy = buildSceneTextOverlayCopy({
      screenText: 'Ưu tiên góc bóng râm ven bờ',
      narration: '',
    })
    expect(copy.headlineHighlight).toBeTruthy()
    expect(copy.headline).toContain(copy.headlineHighlight ?? '')
  })

  it('shortens long footer safely', () => {
    const long = 'Câu phụ rất dài về chiến lược câu cá giữa trưa khi nắng gắt và cá bơi sâu tìm nước mát ven bờ hồ dịch vụ.'
    const copy = buildSceneTextOverlayCopy({
      screenText: 'Tiêu đề ngắn',
      narration: `${long} ${long}`,
    })
    expect(copy.footer).toBeTruthy()
    expect(copy.footer!.length).toBeLessThanOrEqual(73)
  })

  it('handles long screen text without dumping entire narration on image', () => {
    const narration = `${'Mở bài dài '.repeat(20)}. Câu hai ngắn.`
    const copy = buildSceneTextOverlayCopy({ screenText: '', narration })
    expect(copy.headline.length).toBeLessThanOrEqual(111)
    expect(copy.headline.endsWith('…')).toBe(true)
  })
})