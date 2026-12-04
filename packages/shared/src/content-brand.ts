/** Fish & Tree từ episode #12; #1–11 giữ Fishing Lab. Phần mềm vẫn là Fishing Content Studio. */

import { formatProductionCoverCopyBlock, formatProductionCoverDraftBlock } from './production-cover-layout'

export const FT_EPISODE_START = 12

export const FISHING_LAB_LOGO_STUDIO_PATH = 'apps/web/public/logo.png'
export const FISH_AND_TREE_LOGO_STUDIO_PATH = 'apps/web/public/logo-fish-and-tree.png'

export type ContentBrand = {
  id: 'fishing_lab' | 'fish_and_tree'
  channelName: string
  packHeader: string
  brandHashtag: string
  brandHashtagKey: string
  logoStudioPath: string
  logoAttachForChatGpt: string
  logoOverlayNote: string
  coverDraftBranding: string
  coverCopyBranding: string
  sceneBrandingCopy: string
}

const FISHING_LAB_BRAND: ContentBrand = {
  id: 'fishing_lab',
  channelName: 'Fishing Lab',
  packHeader: '=== FISHING LAB — PRODUCTION PACK (độc lập tab mới) ===',
  brandHashtag: '#FishingLab',
  brandHashtagKey: 'fishinglab',
  logoStudioPath: FISHING_LAB_LOGO_STUDIO_PATH,
  logoAttachForChatGpt:
    'Cover (cover.png): đính kèm file logo gốc Fishing Lab (apps/web/public/logo.png) — không tự vẽ lại; đặt logo theo quy chuẩn cover đa nền tảng trong pack. Ảnh cảnh scene_XX: không chèn logo.',
  logoOverlayNote:
    'Logo Fishing Lab: đính kèm file logo gốc (apps/web/public/logo.png). Không tự vẽ lại. Căn trái, tâm logo 25%–32% chiều cao cover (lề trái ≥5%).',
  coverDraftBranding: formatProductionCoverDraftBlock(
    '- Cùng phong cách Fishing Lab: logo gốc, font, màu trắng/vàng, nền đen bo góc viền vàng, trang trí hiện có.',
  ),
  coverCopyBranding: formatProductionCoverCopyBlock(
    '- Logo Fishing Lab gốc: apps/web/public/logo.png (Reference Pack).',
  ),
  sceneBrandingCopy: `=== Visual Consistency V2 — Fishing Lab identity (ảnh cảnh scene_XX) ===
- Photorealistic documentary photography, dọc 9:16.
- Không logo trên ảnh cảnh (logo chỉ cover.png); không yêu cầu AI vẽ/tái tạo logo.
- Số cảnh hai chữ số trong vòng tròn vàng; screenText/tiêu đề trắng/vàng theo contract.`,
}

const FISH_AND_TREE_BRAND: ContentBrand = {
  id: 'fish_and_tree',
  channelName: 'Fish & Tree',
  packHeader: '=== FISH & TREE — PRODUCTION PACK (độc lập tab mới) ===',
  brandHashtag: '#fishandtree',
  brandHashtagKey: 'fishandtree',
  logoStudioPath: FISH_AND_TREE_LOGO_STUDIO_PATH,
  logoAttachForChatGpt:
    'Cover (cover.png): đính kèm file logo Fish & Tree gốc (apps/web/public/logo-fish-and-tree.png) — không tự vẽ lại; đặt logo FT theo quy chuẩn cover đa nền tảng trong pack. Ảnh cảnh scene_XX: không chèn logo.',
  logoOverlayNote:
    'Logo FT (Fish & Tree): đính kèm file PNG gốc (apps/web/public/logo-fish-and-tree.png). Không thiết kế lại. Căn trái, tâm logo 25%–32% chiều cao cover (lề trái ≥5%).',
  coverDraftBranding: formatProductionCoverDraftBlock(
    '- Cùng phong cách Fish & Tree: logo FT gốc, font, màu trắng/vàng, nền đen bo góc viền vàng, trang trí hiện có.',
  ),
  coverCopyBranding: formatProductionCoverCopyBlock(
    '- Logo FT (Fish & Tree) gốc: apps/web/public/logo-fish-and-tree.png (Reference Pack).',
  ),
  sceneBrandingCopy: `=== Visual Consistency V2 — Fish & Tree identity (ảnh cảnh scene_XX) ===
- Photorealistic documentary photography, dọc 9:16 (minh họa khoa học chỉ khi narration là cơ chế/sơ đồ).
- Không logo trên ảnh cảnh (logo FT chỉ cover.png); không yêu cầu AI vẽ/tái tạo logo.
- Số cảnh hai chữ số trong vòng tròn vàng; screenText/tiêu đề trắng/vàng theo contract.`,
}

export function parseEpisodeNumberFromTitle(title: string): number | undefined {
  const m = /(?:fishing\s*lab|ft|lab)\s*#\s*(\d+)/i.exec(title.trim())
  if (!m) return undefined
  const n = Number(m[1])
  return Number.isFinite(n) && n > 0 ? n : undefined
}

export function formatEpisodeLabel(episodeNumber: number, brand = resolveContentBrand(episodeNumber)): string {
  if (brand.id === 'fish_and_tree') return `Episode: FT #${episodeNumber}`
  return `Episode: Fishing Lab #${episodeNumber}`
}

/** #1–11 → Fishing Lab (lịch sử); #12+ hoặc không có số tập → Fish & Tree. */
export function resolveContentBrand(episodeNumber?: number | null): ContentBrand {
  if (episodeNumber != null && episodeNumber > 0 && episodeNumber < FT_EPISODE_START) {
    return FISHING_LAB_BRAND
  }
  return FISH_AND_TREE_BRAND
}

export function resolveProductionEpisodeNumber(
  episodeNumber?: number | null,
  title?: string,
): number | undefined {
  if (episodeNumber != null && Number.isFinite(episodeNumber) && episodeNumber > 0) {
    return episodeNumber
  }
  return parseEpisodeNumberFromTitle(title ?? '')
}

/** Logo trên cover.png — không dùng cho ảnh từng cảnh. */
export function productionLogoNote(episodeNumber?: number | null): string {
  return resolveContentBrand(episodeNumber).logoOverlayNote
}

export function productionSceneBrandingNote(episodeNumber?: number | null): string {
  const brand = resolveContentBrand(episodeNumber)
  return `Ảnh cảnh: không logo; số cảnh (vòng tròn vàng) + screenText trắng/vàng; 9:16 — phong cách ${brand.channelName}.`
}

/** Tiêu đề ảnh bìa — không gồm FT # / Fishing Lab # (episode chỉ nội bộ). */
export function productionCoverDisplayTitle(title: string): string {
  const stripped = title
    .trim()
    .replace(/^(?:FT|Fishing\s*Lab)\s*#\s*\d+\s*[—–-]\s*/i, '')
    .trim()
  return stripped || title.trim()
}