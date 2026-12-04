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
  FISHING: 'Mẹo & kỹ thuật câu cá',
  FISH_FARMING: 'Nuôi cá',
  FISH_CARE: 'Chăm sóc cá',
  FISHING_GEAR: 'Thiết bị & bảo dưỡng',
  FISH_DISCOVERY: 'Khám phá & sinh học cá',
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
  FISH_FARMING:
    'Ao hồ, cho ăn, oxy, mùa mưa; kinh nghiệm vận hành; không bịa năng suất/giá; tránh format “N bước nuôi”.',
  FISH_CARE:
    'Nuôi dưỡng cá cảnh/hồ kính: nước, lọc, thay nước, oxy, hành vi, dấu hiệu sức khỏe; KHÔNG gồm kỹ thuật đi câu, trục/dây/máy câu, mồi, ném.',
  FISHING:
    'Kỹ thuật & mẹo câu tại ao/sông/biển: điểm thả, mồi, nhịp, quan sát nước, xử lý khi câu — không bảo dưỡng đồ câu chi tiết.',
  FISHING_GEAR:
    'Dây, trục, máy, cần, mồi lưu trữ, bảo quản/sửa đồ câu; so sánh trung lập; không bịa thông số.',
  FISH_DISCOVERY:
    'Loài, tập tính, điểm khám phá; giải trí nhẹ có kiến thức; không khẳng định hiếm/sốc; không bịa địa danh cụ thể.',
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

/** Đếm ý tưởng theo nhóm nội dung — mỗi ý tưởng tối đa một nhóm (đồng bộ trang Chủ đề). */
export function buildIdeasByContentPillarCounts(
  ideas: ReadonlyArray<{ category: string; notes?: string | null }>,
): { counts: Record<ContentPillar, number>; unassigned: number } {
  const counts = Object.fromEntries(CONTENT_PILLARS.map((pillar) => [pillar, 0])) as Record<ContentPillar, number>
  let unassigned = 0
  for (const idea of ideas) {
    const pillar = resolveContentPillarForIdea({ category: idea.category, notes: idea.notes ?? '' })
    if (pillar) counts[pillar] += 1
    else unassigned += 1
  }
  return { counts, unassigned }
}