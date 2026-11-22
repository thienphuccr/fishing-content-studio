import {
  CONTENT_PILLAR_LABELS,
  CONTENT_PILLARS,
  isContentPillar,
  type ContentPillar,
} from '@fcs/shared'
import type { IdeaSuggestionDto } from './llm.types'

type SignalRule = { pillar: ContentPillar; pattern: RegExp; weight?: number }

/** Tín hiệu nội dung — ưu tiên cụm rõ; không chỉ một từ “câu/cá/máy”. */
const CONTENT_SIGNALS: SignalRule[] = [
  // FISH_CARE — bể, nước nuôi, sức khỏe cá cảnh / cá trong hồ kính
  { pillar: 'FISH_CARE', pattern: /\bcá cảnh\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bbể (kính|cảnh|nhà)\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bthay nước\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bnước bể\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\blọc (nước|bể|hồ cá)\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\boxy (hòa tan|bể)\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bph (nước|bể)\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\brêu (bể|kính)\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bđèn bể\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bcá (bơi|ăn) chậm\b/i, weight: 2 },
  { pillar: 'FISH_CARE', pattern: /\bhành vi (bơi|ăn).{0,24}(bể|cảnh|kính)\b/i, weight: 2 },
  // FISHING_GEAR — đồ câu, trục, dây, máy
  { pillar: 'FISHING_GEAR', pattern: /\btrục (câu|cần)\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\blăng xê\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\bổ bi\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\b(máy câu|máy quay)\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\b(dây|cuộn) (PE|mono|câu)\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\bcần (câu|spinning|casting)\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\bxoắn (dây|tít|line)\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\b(lần|vài lần) ném\b/i, weight: 2 },
  { pillar: 'FISHING_GEAR', pattern: /\bném (mồi|câu|lure)\b/i, weight: 1 },
  { pillar: 'FISHING_GEAR', pattern: /\bleader\b/i, weight: 1 },
  { pillar: 'FISHING_GEAR', pattern: /\bspool\b/i, weight: 2 },
  // FISHING — kỹ thuật / mẹo hiện trường (không bảo dưỡng đồ)
  { pillar: 'FISHING', pattern: /\bđiểm câu\b/i, weight: 2 },
  { pillar: 'FISHING', pattern: /\bnhịp thả\b/i, weight: 2 },
  { pillar: 'FISHING', pattern: /\bcắn (mồi|câu)\b/i, weight: 2 },
  { pillar: 'FISHING', pattern: /\bcâu (đêm|đáy|sông|biển|hồ)\b/i, weight: 2 },
  { pillar: 'FISHING', pattern: /\b(thả|chọn) mồi\b/i, weight: 1 },
  { pillar: 'FISHING', pattern: /\bquan sát (mặt )?(ao|hồ|nước).{0,30}câu\b/i, weight: 1 },
  // FISH_FARMING
  { pillar: 'FISH_FARMING', pattern: /\bao nuôi\b/i, weight: 2 },
  { pillar: 'FISH_FARMING', pattern: /\bcho (cá )?ăn\b/i, weight: 2 },
  { pillar: 'FISH_FARMING', pattern: /\bsục khí\b/i, weight: 2 },
  { pillar: 'FISH_FARMING', pattern: /\bthức ăn (hạt|cá)\b/i, weight: 2 },
  { pillar: 'FISH_FARMING', pattern: /\bmặt ao.{0,40}(cho ăn|thức ăn)\b/i, weight: 2 },
  // FISH_DISCOVERY
  { pillar: 'FISH_DISCOVERY', pattern: /\b(tập tính|sinh học) (cá|loài)\b/i, weight: 2 },
  { pillar: 'FISH_DISCOVERY', pattern: /\bkhám phá (loài|cá)\b/i, weight: 2 },
  { pillar: 'FISH_DISCOVERY', pattern: /\bloài cá\b/i, weight: 2 },
]

const STRONG_SIGNAL_SCORE = 3

function scorePillarContent(blob: string): Record<ContentPillar, number> {
  const scores = Object.fromEntries(CONTENT_PILLARS.map((p) => [p, 0])) as Record<ContentPillar, number>
  for (const rule of CONTENT_SIGNALS) {
    if (rule.pattern.test(blob)) {
      scores[rule.pillar] += rule.weight ?? 1
    }
  }
  return scores
}

function topPillarScores(scores: Record<ContentPillar, number>): {
  top: ContentPillar | null
  topScore: number
  secondScore: number
} {
  let top: ContentPillar | null = null
  let topScore = 0
  let secondScore = 0
  for (const p of CONTENT_PILLARS) {
    const s = scores[p]
    if (s > topScore) {
      secondScore = topScore
      topScore = s
      top = p
    } else if (s > secondScore) {
      secondScore = s
    }
  }
  return { top, topScore, secondScore }
}

export function ideaPillarContentAlignmentError(
  row: IdeaSuggestionDto,
  allowedPillars?: ContentPillar[],
): string | null {
  if (!isContentPillar(row.pillar)) return null

  const declared = row.pillar
  if (allowedPillars?.length && !allowedPillars.includes(declared)) {
    const labels = allowedPillars.map((p) => CONTENT_PILLAR_LABELS[p]).join(', ')
    return `pillar "${declared}" không thuộc nhóm đã chọn (${labels}).`
  }

  const blob = [row.title, row.hook, row.contentAngle, row.targetAudience].join(' ').toLowerCase()
  const scores = scorePillarContent(blob)
  const { top, topScore, secondScore } = topPillarScores(scores)
  const declaredScore = scores[declared]

  if (top && top !== declared && topScore >= STRONG_SIGNAL_SCORE && declaredScore <= 1) {
    return `Nội dung thuộc nhóm “${CONTENT_PILLAR_LABELS[top]}”, không khớp pillar “${CONTENT_PILLAR_LABELS[declared]}”.`
  }

  if (allowedPillars?.length === 1) {
    const want = allowedPillars[0]!
    if (
      top &&
      top !== want &&
      topScore >= STRONG_SIGNAL_SCORE &&
      topScore >= declaredScore + 2 &&
      topScore > secondScore
    ) {
      return `Chủ đề không thuộc phạm vi “${CONTENT_PILLAR_LABELS[want]}” (gần với “${CONTENT_PILLAR_LABELS[top]}”).`
    }
  }

  return null
}