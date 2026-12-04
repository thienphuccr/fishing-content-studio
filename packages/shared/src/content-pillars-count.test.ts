import { describe, expect, it } from 'vitest'
import { buildIdeasByContentPillarCounts, formatIdeaContentPillarNote } from './content-pillars'

describe('buildIdeasByContentPillarCounts', () => {
  it('counts each idea once and matches list length', () => {
    const ideas = [
      { category: 'FISHING_TIPS', notes: formatIdeaContentPillarNote('FISHING') },
      { category: 'GEAR_REVIEW', notes: '' },
      { category: 'ENTERTAINMENT', notes: '' },
    ]
    const { counts, unassigned } = buildIdeasByContentPillarCounts(ideas)
    expect(counts.FISHING).toBe(1)
    expect(counts.FISHING_GEAR).toBe(1)
    expect(unassigned).toBe(1)
    expect(
      Object.values(counts).reduce((sum, n) => sum + n, 0) + unassigned,
    ).toBe(ideas.length)
  })
})