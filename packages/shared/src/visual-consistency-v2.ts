import { resolveContentBrand } from './content-brand'
import { PRODUCTION_COVER_LAYOUT_RULES, PRODUCTION_COVER_ASPECT_NOTE } from './production-cover-layout'

/** Visual Consistency V2 — nhân vật, bối cảnh, nhận diện kênh (draft + copy ảnh). */

import {
  buildCharacterLockCopyBlock,
  detectCharacterProfileConflicts,
  formatVisualBibleCopyBlock,
  resolveCharacterProfileLock,
} from './character-profile-v2'
import { sceneOmitsHumanSubjects } from './scene-human-subjects'

export { sceneOmitsHumanSubjects }

export const VISUAL_CONSISTENCY_V2_CHARACTER_DRAFT = `Visual Consistency V2 — Character Profile (cấp video, ghi rõ trong sharedVisualContext.mainSubject và consistencyNotes):
- Ưu tiên người Việt trưởng thành; đa dạng GIỮA các video khác nhau.
- TRONG một video: nhất quán khuôn mặt, độ tuổi, tóc, trang phục và thiết bị xuyên suốt các cảnh có người.
- Không mặc định mọi nhân vật là nam trung niên.
- Gợi ý khi chủ đề không chỉ định sẵn: nam ~22–30 (ngoại hình sáng, phong cách thể thao); nữ ~22–30 (năng động, tự nhiên); có thể nam và nữ cùng xuất hiện; cần thủ lớn tuổi khi nội dung phù hợp.
- Nếu đã mô tả nhân vật cụ thể (tên, màu áo, phao, tuổi…) — giữ nguyên, không tự thay.`

export const VISUAL_CONSISTENCY_V2_OUTFIT_DIVERSITY_DRAFT = `Visual Consistency V2 — Character & Outfit Diversity (giữa các video; không áp khi kịch bản đã mô tả cụ thể):
- Định hướng mềm (không quota bắt buộc): luân phiên ~40% nam trẻ, ~40% nữ trẻ, ~20% cần thủ trung niên khi chọn nhân vật cho video mới.
- Đa dạng trang phục giữa các video: Sport Fishing, Casual, Outdoor Adventure, Minimalist, Experienced Angler.
- Không mặc định mọi nhân vật áo navy/olive, đội nón giống nhau hay lặp một bộ trang phục.
- Đa dạng màu sắc, kiểu áo, quần và phụ kiện phù hợp bối cảnh; trang phục thực tế, an toàn, đúng thời tiết và hoạt động câu cá.
- TRONG một video: sau khi chọn nhân vật và outfit, giữ nguyên xuyên suốt mọi cảnh có người.
- Kịch bản đã duyệt: không tự đổi nhân vật hay trang phục.
- Không hardcode nhân vật/trang phục theo số thứ tự video.`

export const VISUAL_CONSISTENCY_V2_SCENE_DRAFT = `Visual Consistency V2 — Scene consistency:
- Xác định bối cảnh chính (hồ, sông, biển, tàu…) và giữ nhất quán ánh sáng/thời gian.
- Mỗi cảnh minh họa đúng hành động trong narration; không thêm người vào cảnh chỉ có cá hoặc địa hình dưới nước.
- Cảnh nội dung tương tự: khác góc máy và hành động rõ ràng.
- Không dùng pose “tổng kết/kết luận” khi narration là quan sát hoặc thao tác kỹ thuật.
- imagePromptEn: photorealistic documentary photography, vertical 9:16; không collage; không chữ/watermark trong ảnh.`

export function visualConsistencyV2CoverCopy(episodeNumber?: number | null): string {
  return resolveContentBrand(episodeNumber).coverCopyBranding
}

export function draftVisualConsistencyV2Guidance(episodeNumber?: number | null): string {
  const brand = resolveContentBrand(episodeNumber)
  return `${VISUAL_CONSISTENCY_V2_CHARACTER_DRAFT}
${VISUAL_CONSISTENCY_V2_OUTFIT_DIVERSITY_DRAFT}
${VISUAL_CONSISTENCY_V2_SCENE_DRAFT}
${brand.sceneBrandingCopy}
${brand.coverDraftBranding}`
}

export { scriptHasExplicitCharacterProfile } from './character-profile-v2'

export const VISUAL_CONSISTENCY_V2_CHARACTER_COPY_LOCKED = `=== Visual Consistency V2 — Character Profile ===
Kịch bản ĐÃ mô tả nhân vật cụ thể — tuyệt đối KHÔNG thay tuổi, giới, khuôn mặt, trang phục, nón hay màu phao.
Giữ đúng Subject, sceneVisual và imagePromptEn từng cảnh; đồng nhất xuyên suốt video.
Không áp gợi ý luân phiên giới/trang phục (40/40/20) hay đổi outfit — kịch bản đã duyệt giữ nguyên.`

export const VISUAL_CONSISTENCY_V2_OUTFIT_DIVERSITY_COPY = `=== Visual Consistency V2 — Character & Outfit Diversity ===
- Định hướng mềm giữa các video (không quota): ~40% nam trẻ, ~40% nữ trẻ, ~20% trung niên.
- Phong cách outfit có thể chọn (một hồ sơ/video): Sport Fishing, Casual, Outdoor Adventure, Minimalist, Experienced Angler.
- Không mặc định navy/olive, nón giống nhau hay một bộ đồ lặp lại mọi video.
- Màu sắc, kiểu áo, quần, phụ kiện phù hợp bối cảnh; thực tế, an toàn, đúng thời tiết và câu cá.
- Trong video này: sau khi chốt nhân vật + trang phục, giữ nguyên mọi cảnh có người.
- Không gán nhân vật/outfit theo số thứ tự video.`

export const VISUAL_CONSISTENCY_V2_CHARACTER_COPY_DEFAULT = `=== Visual Consistency V2 — Character Profile ===
Chưa có hồ sơ nhân vật chi tiết — chọn một hồ sơ cấp video và GIỮ xuyên suốt:
- Ưu tiên người Việt trưởng thành; đa dạng giữa các video (không lặp lại cùng một archetype).
- Gợi ý: nam ~22–30 (sáng, thể thao); nữ ~22–30 (năng động); có thể nam+nữ; cần thủ lớn tuổi khi phù hợp chủ đề.
- Không mặc định tất cả là nam trung niên.
- Trong video này: mặt, tóc, trang phục, thiết bị phải giống nhau ở mọi cảnh có người.`

export const VISUAL_CONSISTENCY_V2_SCENE_COPY = `=== Visual Consistency V2 — Scene consistency ===
- Đọc bối cảnh chính (hồ/sông/biển…) từ dữ liệu cảnh; không đổi loại nước hay thiết bị sai môi trường.
- Mỗi cảnh: đúng hành động narration; phân biệt cảnh tương tự bằng góc máy và hành động.
- Cảnh được đánh dấu “không người”: không thêm cần thủ vào frame.
- Không pose kết luận khi narration chỉ quan sát hoặc thao tác kỹ thuật.
- Thời lượng (giây) mỗi cảnh lấy từ kịch bản đã duyệt — không kéo narration để khớp số; tốc độ TTS chỉ ước lượng, không đo chính xác bằng ký tự/giây.`

export const VISUAL_CONSISTENCY_V2_BRANDING_COPY = `=== Visual Consistency V2 — Fishing Lab identity (ảnh cảnh scene_XX) ===
- Photorealistic documentary photography, dọc 9:16.
- Logo Fishing Lab góc trên trái; số cảnh hai chữ số trong vòng tròn vàng.
- Tiêu đề screenText cảnh: trắng/vàng, nền đen bo góc viền vàng phía trên (KHÔNG dùng vị trí này cho cover.png).
- Chú thích dưới ảnh cảnh: ngắn, ưu tiên ~8–14 từ, đúng ý screenText/narration — không tự sửa narration đã duyệt.`

/** @deprecated dùng ContentBrand.coverDraftBranding / formatProductionCoverDraftBlock */
export const VISUAL_CONSISTENCY_V2_COVER_DRAFT = `Visual Consistency V2 — Ảnh bìa cover.png (đa nền tảng):
${PRODUCTION_COVER_ASPECT_NOTE}
${PRODUCTION_COVER_LAYOUT_RULES}`

/** @deprecated dùng ContentBrand.coverCopyBranding / formatProductionCoverCopyBlock */
export const VISUAL_CONSISTENCY_V2_COVER_COPY = VISUAL_CONSISTENCY_V2_COVER_DRAFT

export type { SceneTextSlice } from './character-profile-v2'
import type { SceneTextSlice } from './character-profile-v2'

export type VisualConsistencyV2CopyOptions = {
  introduction?: string | null
  episodeNumber?: number | null
}

export function buildVisualConsistencyV2CopyBrief(
  scenes: SceneTextSlice[],
  options?: VisualConsistencyV2CopyOptions,
): string {
  const brand = resolveContentBrand(options?.episodeNumber)
  const sorted = [...scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)
  const lock = resolveCharacterProfileLock(options?.introduction, sorted)
  const conflicts = detectCharacterProfileConflicts(lock, sorted)

  let characterBlock: string
  if (lock.locked) {
    const parts: string[] = []
    if (lock.bible) {
      parts.push(formatVisualBibleCopyBlock(lock.bible), '')
    }
    parts.push(buildCharacterLockCopyBlock(lock))
    characterBlock = parts.join('\n')
  } else {
    characterBlock = `${VISUAL_CONSISTENCY_V2_CHARACTER_COPY_DEFAULT}

${VISUAL_CONSISTENCY_V2_OUTFIT_DIVERSITY_COPY}`
  }

  const noHuman = sorted
    .filter((s) => sceneOmitsHumanSubjects(s.visualDescription, s.imagePromptEn))
    .map((s) => String(s.sceneOrder).padStart(2, '0'))

  const lines = [
    characterBlock,
    '',
    VISUAL_CONSISTENCY_V2_SCENE_COPY,
    '',
    brand.sceneBrandingCopy,
    '',
    brand.coverCopyBranding,
  ]

  if (noHuman.length) {
    lines.push(
      '',
      `Cảnh không có người (scene_${noHuman.join(', scene_')}): KHÔNG thêm cần thủ/người vào ảnh.`,
    )
  }

  if (conflicts.length) {
    lines.push(
      '',
      '=== CẢNH BÁO — Hồ sơ nhân vật vs sceneVisual/imagePromptEn ===',
      ...conflicts.map((w) => `- ${w}`),
      '- Ưu tiên chỉnh dữ liệu kịch bản cho khớp; không tự đổi giới/ngoại hình khi vẽ.',
    )
  }

  return lines.join('\n')
}