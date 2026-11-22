import {
  IDEA_PILLAR_NOTE_PREFIX,
  isContentPillar,
  parseContentPillarFromNotes,
  type ContentPillar,
} from './content-pillars'

export const IDEA_LAB_EPISODE_PREFIX = 'labEpisode='
export const IDEA_CONTENT_GOAL_PREFIX = 'contentGoal='

export const CONTENT_GOALS = ['knowledge', 'engagement', 'affiliate', 'attraction', 'mixed'] as const
export type ContentGoal = (typeof CONTENT_GOALS)[number]

export const CONTENT_GOAL_LABELS: Record<ContentGoal, string> = {
  knowledge: 'Kiến thức',
  engagement: 'Tương tác',
  affiliate: 'Affiliate',
  attraction: 'Thu hút',
  mixed: 'Hỗn hợp',
}

const METADATA_PREFIXES = [IDEA_PILLAR_NOTE_PREFIX, IDEA_LAB_EPISODE_PREFIX, IDEA_CONTENT_GOAL_PREFIX] as const

function isMetadataLine(line: string): boolean {
  const row = line.trim()
  return METADATA_PREFIXES.some((prefix) => row.startsWith(prefix))
}

export function isContentGoal(value: string): value is ContentGoal {
  return (CONTENT_GOALS as readonly string[]).includes(value)
}

export function parseLabEpisodeFromNotes(notes: string): number | undefined {
  const trimmed = notes.trim()
  if (!trimmed) return undefined
  for (const line of trimmed.split('\n')) {
    const row = line.trim()
    if (!row.startsWith(IDEA_LAB_EPISODE_PREFIX)) continue
    const raw = row.slice(IDEA_LAB_EPISODE_PREFIX.length).trim()
    const n = Number.parseInt(raw, 10)
    if (Number.isFinite(n) && n >= 1 && n <= 9999) return n
  }
  return undefined
}

export function parseContentGoalFromNotes(notes: string): ContentGoal | undefined {
  const trimmed = notes.trim()
  if (!trimmed) return undefined
  for (const line of trimmed.split('\n')) {
    const row = line.trim()
    if (!row.startsWith(IDEA_CONTENT_GOAL_PREFIX)) continue
    const value = row.slice(IDEA_CONTENT_GOAL_PREFIX.length).trim()
    if (isContentGoal(value)) return value
  }
  return undefined
}

/** Phần ghi chú tự do — bỏ các dòng metadata chuẩn, giữ nội dung khác. */
export function parseFreeformNotesBody(notes: string): string {
  if (!notes.trim()) return ''
  return notes
    .split(/\r?\n/)
    .filter((line) => !isMetadataLine(line))
    .join('\n')
    .trim()
}

export const stripIdeaMetadataFromNotes = parseFreeformNotesBody

export type IdeaNotesMetadataInput = {
  contentPillar?: ContentPillar | '' | null
  labEpisode?: number | '' | null
  contentGoal?: ContentGoal | '' | null
}

function resolveField<T>(
  patch: T | '' | null | undefined,
  existing: T | undefined,
): T | undefined {
  if (patch === undefined) return existing
  if (patch === '' || patch === null) return undefined
  return patch
}

/**
 * Ghép metadata vào notes — thay từng khóa metadata, không xóa dòng ghi chú khác.
 * Metadata đặt đầu file theo thứ tự pillar → episode → goal.
 */
/** @param notesOrBody — toàn bộ notes cũ hoặc phần ghi chú tự do (form tách metadata ra). */
export function mergeIdeaNotesMetadata(notesOrBody: string, patch: IdeaNotesMetadataInput = {}): string {
  const body = parseFreeformNotesBody(notesOrBody)
  const pillar = resolveField(patch.contentPillar, parseContentPillarFromNotes(notesOrBody))
  const episode = resolveField(patch.labEpisode, parseLabEpisodeFromNotes(notesOrBody))
  const goal = resolveField(patch.contentGoal, parseContentGoalFromNotes(notesOrBody))

  const meta: string[] = []
  if (pillar) meta.push(`${IDEA_PILLAR_NOTE_PREFIX}${pillar}`)
  if (episode != null) meta.push(`${IDEA_LAB_EPISODE_PREFIX}${episode}`)
  if (goal) meta.push(`${IDEA_CONTENT_GOAL_PREFIX}${goal}`)

  if (meta.length === 0) return body
  if (!body) return meta.join('\n')
  return `${meta.join('\n')}\n${body}`
}