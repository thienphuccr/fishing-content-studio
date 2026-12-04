import { parseLabEpisodeFromNotes } from './idea-notes-metadata'

export function maxLabEpisodeInNotesList(notesList: Iterable<string>): number {
  let max = 0
  for (const notes of notesList) {
    const ep = parseLabEpisodeFromNotes(notes)
    if (ep != null && ep > max) max = ep
  }
  return max
}

/** Số tập liên tiếp sau max hiện có (không ghi DB). */
export function nextLabEpisodesAfterMax(max: number, count: number): number[] {
  const safeCount = Math.max(1, Math.min(Math.floor(count) || 1, 50))
  const base = Math.max(0, Math.floor(max) || 0)
  return Array.from({ length: safeCount }, (_, index) => base + 1 + index)
}