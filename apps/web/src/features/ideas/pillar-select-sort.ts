import { CONTENT_PILLARS, type ContentPillar } from '@/lib/content-pillars'

export type IdeaPillarCounts = Partial<Record<ContentPillar, number>>

export function sortContentPillarsByIdeaCount(counts: IdeaPillarCounts): ContentPillar[] {
  return [...CONTENT_PILLARS]
    .map((pillar, index) => ({ pillar, index, count: counts[pillar] ?? 0 }))
    .sort((a, b) => a.count - b.count || a.index - b.index)
    .map((row) => row.pillar)
}