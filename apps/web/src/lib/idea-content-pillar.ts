import {
  CONTENT_PILLAR_LABELS,
  parseContentPillarFromNotes,
  resolveContentPillarForIdea,
  type ContentPillar,
} from '@fcs/shared'
import type { IdeaCategory } from '@/types/api'
import { IDEA_CATEGORY_LABEL } from '@/lib/labels'

export function ideaStoredContentPillar(notes?: string | null): ContentPillar | undefined {
  return parseContentPillarFromNotes(notes ?? '')
}

/** Nhãn nhóm nội dung đồng bộ với AI gợi ý (pillar trong notes) và dropdown gợi ý. */
export function ideaContentGroupLabel(idea: { category: IdeaCategory; notes?: string | null }): string {
  const pillar = resolveContentPillarForIdea({ category: idea.category, notes: idea.notes ?? '' })
  if (pillar) return CONTENT_PILLAR_LABELS[pillar]
  return IDEA_CATEGORY_LABEL[idea.category]
}