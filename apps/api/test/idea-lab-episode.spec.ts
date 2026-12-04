import { describe, expect, it } from 'vitest'
import { mergeIdeaNotesMetadata, maxLabEpisodeInNotesList, nextLabEpisodesAfterMax } from '@fcs/shared'

describe('lab episode allocation helpers', () => {
  it('computes max and consecutive next episodes', () => {
    const notes = [
      mergeIdeaNotesMetadata('', { labEpisode: 4 }),
      mergeIdeaNotesMetadata('', { labEpisode: 12 }),
    ]
    expect(maxLabEpisodeInNotesList(notes)).toBe(12)
    expect(nextLabEpisodesAfterMax(maxLabEpisodeInNotesList(notes), 3)).toEqual([13, 14, 15])
  })
})