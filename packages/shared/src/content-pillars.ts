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