import { describe, expect, it } from 'vitest'
import { inferContentPillarFromTitle } from './infer-content-pillar-from-title'

describe('inferContentPillarFromTitle', () => {
  it('nhận diện câu biển / thiết bị / kỹ thuật / khám phá', () => {
    expect(inferContentPillarFromTitle('Câu mực đêm trên biển — nhịp kéo nhẹ')).toBe('FISHING')
    expect(inferContentPillarFromTitle('Khi nào nên đổi dây PE 8 lb?')).toBe('FISHING_GEAR')
    expect(inferContentPillarFromTitle('Thắt knot Palomar nhanh hơn cho lure nhỏ')).toBe('FISHING_GEAR')
    expect(inferContentPillarFromTitle('Tập tính săn mồi của cá chình sông')).toBe('FISH_DISCOVERY')
  })

  it('không gán mặc định khi tiêu đề mơ hồ', () => {
    expect(inferContentPillarFromTitle('Ý tưởng video')).toBeUndefined()
  })
})