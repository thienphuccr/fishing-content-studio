import { inferContentPillarFromTitle } from '@fcs/shared'
import { describe, expect, it } from 'vitest'

describe('inferContentPillarFromTitle', () => {
  it('phân loại biển, gear, khám phá', () => {
    expect(inferContentPillarFromTitle('Câu mực đêm trên biển')).toBe('FISHING')
    expect(inferContentPillarFromTitle('Khi nào đổi dây PE 8 lb?')).toBe('FISHING_GEAR')
    expect(inferContentPillarFromTitle('Tập tính săn mồi của cá chình sông')).toBe('FISH_DISCOVERY')
  })
})