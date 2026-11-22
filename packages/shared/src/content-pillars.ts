/** Nhóm nội dung TikTok Phase 5.6 — map sang IdeaCategory Prisma khi lưu Idea. */
export const CONTENT_PILLARS = [
  'FISHING',
  'FISH_FARMING',
  'FISH_CARE',
  'FISHING_GEAR',
  'FISH_DISCOVERY',
] as const

export type ContentPillar = (typeof CONTENT_PILLARS)[number]

export const CONTENT_PILLAR_LABELS: Record<ContentPillar, string> = {
  FISHING: 'Câu cá',
  FISH_FARMING: 'Nuôi cá',
  FISH_CARE: 'Chăm sóc cá',
  FISHING_GEAR: 'Thiết bị & sản phẩm',
  FISH_DISCOVERY: 'Khám phá loài cá',
}

/** Category Idea mặc định khi lưu ý tưởng AI. */
export const PILLAR_DEFAULT_IDEA_CATEGORY: Record<ContentPillar, string> = {
  FISHING: 'FISHING_TIPS',
  FISH_FARMING: 'FISHING_KNOWLEDGE',
  FISH_CARE: 'FISHING_KNOWLEDGE',
  FISHING_GEAR: 'GEAR_REVIEW',
  FISH_DISCOVERY: 'FISH_SPECIES',
}

export function isContentPillar(value: string): value is ContentPillar {
  return (CONTENT_PILLARS as readonly string[]).includes(value)
}

export function normalizeTitleForDedupe(title: string) {
  return title.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Lưu trong Idea.notes khi tạo từ gợi ý AI — không cần migrate schema. */
export const IDEA_PILLAR_NOTE_PREFIX = 'contentPillar='

export const CONTENT_PILLAR_PROMPT_GUIDE: Record<ContentPillar, string> = {
  FISHING: 'Kỹ thuật, mẹo, bối cảnh câu tại VN; tránh hứa chắc chắn có cá.',
  FISH_FARMING: 'Nuôi trồng thủy sản, ao hồ, kinh nghiệm thực tế; không bịa năng suất hay giá.',
  FISH_CARE: 'Chăm sóc, môi trường nước, sức khỏe cá cảnh/hồ; không chẩn đoán bệnh chắc chắn.',
  FISHING_GEAR: 'Thiết bị, đồ câu; mô tả trung lập, không bịa thông số kỹ thuật.',
  FISH_DISCOVERY: 'Giới thiệu loài, sinh thái, điểm câu; kiến thức mang tính gợi ý, không khẳng định hiếm/gấm.',
}

const UNAMBIGUOUS_CATEGORY_PILLAR: Partial<Record<string, ContentPillar>> = {
  FISHING_TIPS: 'FISHING',
  GEAR_REVIEW: 'FISHING_GEAR',
  FISH_SPECIES: 'FISH_DISCOVERY',
}

export function formatIdeaContentPillarNote(pillar: ContentPillar) {
  return `${IDEA_PILLAR_NOTE_PREFIX}${pillar}`
}

export function parseContentPillarFromNotes(notes: string): ContentPillar | undefined {
  const trimmed = notes.trim()
  if (!trimmed) return undefined
  for (const line of trimmed.split('\n')) {
    const row = line.trim()
    if (!row.startsWith(IDEA_PILLAR_NOTE_PREFIX)) continue
    const value = row.slice(IDEA_PILLAR_NOTE_PREFIX.length).trim()
    if (isContentPillar(value)) return value
  }
  return undefined
}

/** Ưu tiên pillar lưu trong notes; chỉ suy từ category khi không mơ hồ. */
export function resolveContentPillarForIdea(input: { category: string; notes?: string }): ContentPillar | undefined {
  const fromNotes = parseContentPillarFromNotes(input.notes ?? '')
  if (fromNotes) return fromNotes
  return UNAMBIGUOUS_CATEGORY_PILLAR[input.category]
}