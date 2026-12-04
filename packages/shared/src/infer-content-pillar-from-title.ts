import { isContentPillar, PILLAR_DEFAULT_IDEA_CATEGORY, type ContentPillar } from './content-pillars'

/** Heuristic nhóm nội dung từ tiêu đề — dùng test/fake LLM, không thay Gemini khi lỗi. */
const PILLAR_TITLE_RULES: Array<{ pillar: ContentPillar; patterns: RegExp }> = [
  {
    pillar: 'FISHING_GEAR',
    patterns:
      /máy câu|reel|dây pe\b|\bpe\b|dây câu|trục|cần câu|knot|khoen|braid|lure|mồi giả|thắt nút|bảo dưỡng|đồ câu|gear|review đồ/i,
  },
  {
    pillar: 'FISH_DISCOVERY',
    patterns: /loài |sinh học|tập tính|cá quý|khám phá|đặc điểm.*cá|cá hiếm|facts về cá/i,
  },
  {
    pillar: 'FISH_CARE',
    patterns: /bể cá|cá cảnh|chăm sóc cá|thay nước|lọc nước|oxy|nhiệt độ nước|thủy sinh/i,
  },
  {
    pillar: 'FISH_FARMING',
    patterns: /nuôi cá|ao nuôi|cho cá ăn|mật độ nuôi|vận hành ao/i,
  },
  {
    pillar: 'FISHING',
    patterns:
      /biển|mực|bạch tuộc|tàu câu|câu biển|câu ngâm|ngâm biển|sông|hồ|ao |câu cá|kỹ thuật câu|mồi |điểm thả|nhịp câu/i,
  },
]

export function inferContentPillarFromTitle(title: string): ContentPillar | undefined {
  const text = title.trim()
  if (!text) return undefined
  for (const rule of PILLAR_TITLE_RULES) {
    if (rule.patterns.test(text)) return rule.pillar
  }
  return undefined
}

export function defaultIdeaCategoryForPillar(pillar: ContentPillar): string {
  return PILLAR_DEFAULT_IDEA_CATEGORY[pillar]
}

export function coerceContentPillar(value: string | undefined, title: string): ContentPillar | undefined {
  if (value && isContentPillar(value)) return value
  return inferContentPillarFromTitle(title)
}