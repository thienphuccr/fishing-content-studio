import { describe, expect, it } from 'vitest'
import {
  mergeIdeaNotesMetadata,
  parseContentPillarFromNotes,
  parseFreeformNotesBody,
  parseLabEpisodeFromNotes,
  resolveContentPillarForIdea,
} from '@fcs/shared'

describe('idea notes metadata', () => {
  it('preserves freeform lines when updating pillar', () => {
    const merged = mergeIdeaNotesMetadata('Ghi chú tay người dùng.', {
      contentPillar: 'FISH_DISCOVERY',
      labEpisode: 5,
      contentGoal: 'knowledge',
    })
    expect(merged).toContain('contentPillar=FISH_DISCOVERY')
    expect(merged).toContain('labEpisode=5')
    expect(merged).toContain('contentGoal=knowledge')
    expect(merged).toContain('Ghi chú tay người dùng.')
    expect(parseFreeformNotesBody(merged)).toBe('Ghi chú tay người dùng.')
  })

  it('does not drop legacy freeform when metadata already on notes', () => {
    const legacy = `contentPillar=FISH_CARE
Dòng ghi chú cũ trước metadata mở rộng.`
    const merged = mergeIdeaNotesMetadata(legacy, { labEpisode: 6 })
    expect(parseContentPillarFromNotes(merged)).toBe('FISH_CARE')
    expect(parseLabEpisodeFromNotes(merged)).toBe(6)
    expect(merged).toContain('Dòng ghi chú cũ')
  })

  it('resolveContentPillarForIdea still reads pillar line', () => {
    const notes = mergeIdeaNotesMetadata('', { contentPillar: 'FISHING', labEpisode: 7 })
    expect(resolveContentPillarForIdea({ category: 'FISHING_KNOWLEDGE', notes })).toBe('FISHING')
  })
})