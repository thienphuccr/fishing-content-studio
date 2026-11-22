import {
  isContentPillar,
  PILLAR_DEFAULT_IDEA_CATEGORY,
  type ContentPillar,
} from '@fcs/shared'
import type { IdeaSuggestionDto } from './llm.types'
import { ideaPillarContentAlignmentError } from './llm-idea-pillar-alignment'
import { ideaTechnicalPlausibilityError } from './llm-technical-plausibility'
import {
  clickbaitError,
  fabricationClaimError,
  listicleFramingError,
} from './llm-content-guards'
import { isNarrationFillerPattern } from './llm-narration-quality'

/** Hook idea: mềm hơn script — chỉ lọc khi bất thường dài (không ép 48 ký tự). */
export const IDEA_HOOK_SOFT_MAX_CHARS = 100

const GENERIC_TITLE_PATTERNS: RegExp[] = [
  /^câu cá$/i,
  /^nuôi cá$/i,
  /^chăm cá$/i,
  /^chăm sóc cá$/i,
  /^đi câu$/i,
  /^mẹo câu cá$/i,
  /^tips câu cá$/i,
  /^review đồ câu$/i,
]

const SERIES_WITHOUT_CONTEXT: RegExp[] = [
  /\b(phần|tập|part)\s*[2-9]\b/i,
  /\bseries\b/i,
  /tiếp theo phần/i,
]

const OVERASSERT_PATTERNS: RegExp[] = [
  /chắc chắn (100\s*%|một trăm phần trăm)/i,
  /luôn luôn (đúng|hiệu quả|thành công)/i,
  /tuyệt đối không (sai|thất bại)/i,
  /hiệu quả (tuyệt đối|100\s*%)/i,
]

const CATEGORY_ALLOWED: Partial<Record<ContentPillar, Set<string>>> = {
  FISHING: new Set(['FISHING_TIPS', 'FISHING_KNOWLEDGE']),
  FISH_FARMING: new Set(['FISHING_KNOWLEDGE']),
  FISH_CARE: new Set(['FISHING_KNOWLEDGE']),
  FISHING_GEAR: new Set(['GEAR_REVIEW']),
  FISH_DISCOVERY: new Set(['FISH_SPECIES']),
}

export type IdeaQualityContext = {
  allowedPillars?: ContentPillar[]
}

export function ideaSuggestionQualityError(
  row: IdeaSuggestionDto,
  context?: IdeaQualityContext,
): string | null {
  const title = row.title.trim()
  const hook = row.hook.trim()
  const angle = row.contentAngle.trim()

  if (title.length < 8) return 'Tiêu đề quá ngắn — cần một vấn đề/mẹo cụ thể.'
  if (angle.length < 12) return 'contentAngle quá chung — mô tả góc khai thác cụ thể.'
  if (row.targetAudience.trim().length < 4) return 'Thiếu đối tượng khán giả rõ.'
  if (row.appealReason.trim().length < 8) return 'Thiếu lý do hấp dẫn cụ thể.'

  for (const pattern of GENERIC_TITLE_PATTERNS) {
    if (pattern.test(title)) return 'Tiêu đề quá chung — nêu vấn đề hoặc bối cảnh cụ thể.'
  }

  const listicle = listicleFramingError(title) ?? listicleFramingError(angle)
  if (listicle) return listicle

  const bait = clickbaitError(title) ?? clickbaitError(hook)
  if (bait) return bait

  const fab =
    fabricationClaimError(title) ??
    fabricationClaimError(hook) ??
    fabricationClaimError(angle) ??
    fabricationClaimError(row.appealReason)
  if (fab) return fab

  if (hook.length > IDEA_HOOK_SOFT_MAX_CHARS) {
    return `Hook quá dài (${hook.length} ký tự) — nên gọn, tự nhiên cho 2–4 giây mở đầu.`
  }

  for (const pattern of SERIES_WITHOUT_CONTEXT) {
    if (pattern.test(title) || pattern.test(angle)) {
      return 'Không tạo ý tưởng kiểu series/tập tiếp khi không có ngữ cảnh.'
    }
  }

  for (const text of [title, hook, angle, row.appealReason]) {
    if (isNarrationFillerPattern(text)) {
      return 'Nội dung chứa mẫu filler/meta không phù hợp.'
    }
    for (const pattern of OVERASSERT_PATTERNS) {
      if (pattern.test(text)) {
        return 'Tránh khẳng định tuyệt đối — dùng ngôn ngữ gợi ý, thực tế.'
      }
    }
  }

  if (!isContentPillar(row.pillar)) return 'pillar không hợp lệ.'

  const pillar = row.pillar as ContentPillar
  const category = row.suggestedCategory.trim()
  const allowed = CATEGORY_ALLOWED[pillar]
  const defaultCat = PILLAR_DEFAULT_IDEA_CATEGORY[pillar]
  if (allowed && !allowed.has(category)) {
    return `suggestedCategory "${category}" không khớp pillar ${pillar} (gợi ý ${defaultCat}).`
  }

  const align = ideaPillarContentAlignmentError(row, context?.allowedPillars)
  if (align) return align

  const tech = ideaTechnicalPlausibilityError({
    title: row.title,
    hook: row.hook,
    contentAngle: row.contentAngle,
  })
  if (tech) return tech

  return null
}

export function filterIdeaSuggestionsByQuality(
  rows: IdeaSuggestionDto[],
  context?: IdeaQualityContext,
): {
  kept: IdeaSuggestionDto[]
  rejected: Array<{ title: string; reason: string }>
} {
  const kept: IdeaSuggestionDto[] = []
  const rejected: Array<{ title: string; reason: string }> = []
  for (const row of rows) {
    const err = ideaSuggestionQualityError(row, context)
    if (err) {
      rejected.push({ title: row.title.slice(0, 60), reason: err })
    } else {
      kept.push(row)
    }
  }
  return { kept, rejected }
}