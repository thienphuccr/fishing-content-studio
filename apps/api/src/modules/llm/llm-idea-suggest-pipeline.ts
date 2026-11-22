import { isContentPillar, type ContentPillar } from '@fcs/shared'
import type { IdeaSuggestionDto } from './llm.types'
import { filterDuplicateIdeaSuggestions, type IdeaDedupeExisting } from './llm-idea-dedupe'
import { filterIdeaSuggestionsByQuality } from './llm-idea-quality'
import {
  semanticDuplicateReason,
  type IdeaTopicFields,
} from './llm-idea-topic-similarity'
import { parseIdeaSuggestions } from './llm-schema'

export type SuggestIdeasMeta = {
  requested: number
  llmRequested: number
  parsedFromLlm: number
  rejectedQuality: number
  rejectedExactDuplicate: number
  rejectedSemanticDuplicate: number
  returned: number
  shortfall: number
  message?: string
}

export type SuggestIdeasPipelineResult = {
  suggestions: IdeaSuggestionDto[]
  meta: SuggestIdeasMeta
}

function buildShortfallMessage(meta: SuggestIdeasMeta): string | undefined {
  if (meta.shortfall <= 0) return undefined
  const parts: string[] = []
  if (meta.rejectedQuality > 0) parts.push(`${meta.rejectedQuality} bị lọc chất lượng`)
  if (meta.rejectedExactDuplicate > 0) parts.push(`${meta.rejectedExactDuplicate} trùng tiêu đề/góc/hook`)
  if (meta.rejectedSemanticDuplicate > 0) parts.push(`${meta.rejectedSemanticDuplicate} trùng ý nội dung`)
  if (meta.parsedFromLlm < meta.llmRequested) {
    parts.push(`Gemini chỉ trả ${meta.parsedFromLlm}/${meta.llmRequested} ý`)
  }
  const detail = parts.length ? ` (${parts.join('; ')})` : ''
  return `Chỉ có ${meta.returned}/${meta.requested} ý hợp lệ và khác nhau${detail}. Có thể gợi ý lại hoặc đổi nhóm nội dung.`
}

/** Lọc trùng ngữ nghĩa trong batch + so với existing (sau dedupe deterministic). */
export function filterSemanticDuplicateIdeas<T extends IdeaSuggestionDto>(
  rows: T[],
  existing: IdeaDedupeExisting[],
): { kept: T[]; dropped: number } {
  const context: IdeaTopicFields[] = existing.map((row) => ({
    title: row.title,
    hook: row.hook,
    contentAngle: row.contentAngle ?? '',
  }))
  const kept: T[] = []
  let dropped = 0

  for (const row of rows) {
    const reason = semanticDuplicateReason(row, context)
    if (reason) {
      dropped += 1
      continue
    }
    kept.push(row)
    context.push(row)
  }
  return { kept, dropped }
}

export function runIdeaSuggestPipeline(input: {
  raw: unknown
  requested: number
  llmRequested: number
  existing: IdeaDedupeExisting[]
  allowedPillars?: ContentPillar[]
}): SuggestIdeasPipelineResult {
  const parsed = parseIdeaSuggestions(input.raw)
  const parsedFromLlm = parsed.length
  const allowedPillars = input.allowedPillars?.filter(isContentPillar)

  const { kept: qualityOk, rejected: qualityRejected } = filterIdeaSuggestionsByQuality(parsed, {
    allowedPillars,
  })

  const afterExact = filterDuplicateIdeaSuggestions(qualityOk, input.existing)
  const rejectedExactDuplicate = qualityOk.length - afterExact.length

  const { kept: afterSemantic, dropped: rejectedSemanticDuplicate } = filterSemanticDuplicateIdeas(
    afterExact,
    input.existing,
  )

  const suggestions = afterSemantic.slice(0, input.requested)
  const meta: SuggestIdeasMeta = {
    requested: input.requested,
    llmRequested: input.llmRequested,
    parsedFromLlm,
    rejectedQuality: qualityRejected.length,
    rejectedExactDuplicate,
    rejectedSemanticDuplicate,
    returned: suggestions.length,
    shortfall: Math.max(0, input.requested - suggestions.length),
  }
  meta.message = buildShortfallMessage(meta)
  return { suggestions, meta }
}

export function buildSuggestIdeasStatsLog(meta: SuggestIdeasMeta) {
  return {
    event: 'ideas.suggest.filtered',
    requested: meta.requested,
    llmRequested: meta.llmRequested,
    parsedFromLlm: meta.parsedFromLlm,
    rejectedQuality: meta.rejectedQuality,
    rejectedExactDuplicate: meta.rejectedExactDuplicate,
    rejectedSemanticDuplicate: meta.rejectedSemanticDuplicate,
    returned: meta.returned,
    shortfall: meta.shortfall,
  }
}