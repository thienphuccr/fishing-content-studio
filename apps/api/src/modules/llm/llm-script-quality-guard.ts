import {
  aquariumFoamDiagnosisError,
  crossSceneCausalDiagnosisWarnings,
  equipmentMaintenanceProtocolError,
  estimatedSpeechSecondsForNarration,
  mechanismCausalAccuracyError,
  narrationVisualMaintenanceMismatch,
  offshoreReelTypeMismatchError,
  peLineEnglishVisualMismatchError,
  sceneOmitsHumanSubjects,
  screenTextFeedingDomainAligned,
  validateOffshoreDeepDraftText,
  validatePeLineDraftText,
} from '@fcs/shared'
import { tokenOverlapRatio } from './llm-draft-scene-quality'
import type { LlmDraft } from './llm.types'

const HEDGE = /có thể|thường|một (giải thích|khả năng)|đôi khi|nhiều khi|gợi ý|phổ biến/i

const FALSE_VERIFICATION = /(đã (được )?(kiểm chứng|xác minh|chứng minh)|nghiên cứu đã chứng minh|khoa học (đã )?xác nhận (chắc|rằng)|đã được khoa học chứng minh)/i

const LATERAL_MECHANISM = /đường bên|lateral line|neuromast|tế bào lông|thụ cảm cơ học|cơ quan cảm giác/i
const WRONG_LATERAL_VISUAL = /lỗ (trên )?vảy|holes? on scales|scale pore|áp lực.{0,40}(vảy|scales)|ép.{0,30}(vảy|scales)/i

const MICRO_MECHANISM_NARRATION = /tế bào|neuromast|giải phẫu|cắt lớp|cơ chế|thụ cảm|ống đường bên|canal/i
const SCIENCE_ILLUSTRATION = /scientific|illustration|cutaway|cross-section|3d (render|illustration)|diagram|minh họa/i

const PRESENTED_AS_REAL_MICRO = /(real|actual|genuine)\s+(electron\s+)?microscop(e|ic)|ảnh hiển vi thật|microscopic photograph of (a )?real/i

export function falseVerificationClaimError(text: string, context: string): string | null {
  const t = text.trim()
  if (t.length < 6) return null
  if (!FALSE_VERIFICATION.test(t)) return null
  if (HEDGE.test(t)) return null
  return `${context}: không tự tuyên bố đã kiểm chứng/xác minh khoa học khi hệ thống chưa có bước xác minh độc lập.`
}

export function lateralLineMisvisualizationError(
  narration: string,
  visualDescription: string,
  imagePromptEn: string,
  sceneIndex: number,
): string | null {
  const blob = `${visualDescription} ${imagePromptEn} ${narration}`
  if (!WRONG_LATERAL_VISUAL.test(blob)) return null
  const narr = narration.toLowerCase()
  if (
    LATERAL_MECHANISM.test(narration) ||
    /tế bào|thụ cảm|áp lực.{0,40}(vảy|lỗ)|ép.{0,30}(tế bào|vảy)/i.test(narr)
  ) {
    return `Cảnh ${sceneIndex + 1}: cơ chế thụ cảm/đường bên — không minh họa bằng lỗ vảy hoặc áp lực ép qua vảy.`
  }
  return null
}

export function sceneNarrationDurationMismatchError(
  scene: { narration: string; durationSeconds?: number },
  sceneIndex: number,
): string | null {
  const duration = scene.durationSeconds
  if (duration == null || duration < 1) return null
  const speech = estimatedSpeechSecondsForNarration(scene.narration)
  if (speech > duration + 0.4) {
    return `Cảnh ${sceneIndex + 1}: narration ~${speech.toFixed(1)}s đọc nhưng duration ${duration}s — rút lời thoại trước khi tăng duration (ước lượng, chưa phải TTS).`
  }
  return null
}

export function screenTextNarrationAlignmentError(
  narration: string,
  screenText: string,
  sceneIndex: number,
): string | null {
  const st = screenText.trim()
  const na = narration.trim()
  if (!st) return null
  if (screenTextFeedingDomainAligned(st, na)) return null
  if (st.length > 56) {
    return `Cảnh ${sceneIndex + 1}: screenText quá dài — giữ ngắn, đúng ý narration.`
  }
  const stNorm = st.toLowerCase()
  const naNorm = na.toLowerCase()
  if (stNorm.length >= 4 && naNorm.includes(stNorm)) return null
  const keywords = stNorm.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3)
  if (keywords.some((w) => naNorm.includes(w))) return null
  const mechanistic =
    /đường bên|tế bào|thụ cảm|neuromast|cơ chế|sinh học|giải phẫu|cắt lớp/i.test(na)
  if (!mechanistic) return null
  if (na.length > 48 && keywords.length >= 1 && tokenOverlapRatio(st, na, 4) < 0.06) {
    return `Cảnh ${sceneIndex + 1}: screenText lệch narration — chỉnh cho khớp ý chính.`
  }
  return null
}

export function biologyIllustrationHintError(
  narration: string,
  visualDescription: string,
  imagePromptEn: string,
  sceneIndex: number,
): string | null {
  if (!MICRO_MECHANISM_NARRATION.test(narration)) return null
  const blob = `${visualDescription} ${imagePromptEn}`.toLowerCase()
  if (SCIENCE_ILLUSTRATION.test(blob)) return null
  if (/photorealistic documentary macro|close-up of (fish )?scale/i.test(blob)) {
    return `Cảnh ${sceneIndex + 1}: narration về cơ chế/tế bào — dùng scientific illustration hoặc cutaway thay vì chỉ macro vảy ngoài.`
  }
  return null
}

export function simulationPresentedAsMicrographError(imagePromptEn: string, sceneIndex: number): string | null {
  if (PRESENTED_AS_REAL_MICRO.test(imagePromptEn)) {
    return `Cảnh ${sceneIndex + 1}: không trình bày minh họa/mô phỏng như ảnh hiển vi thật — ghi rõ scientific illustration nếu không chụp được.`
  }
  return null
}

export function unexpectedHumanInSceneError(
  visualDescription: string,
  imagePromptEn: string,
  sceneIndex: number,
): string | null {
  if (!sceneOmitsHumanSubjects(visualDescription, imagePromptEn)) return null
  if (/\b(angler|fisherman|human hands|cần thủ)\b/i.test(imagePromptEn)) {
    return `Cảnh ${sceneIndex + 1}: sceneVisual không có người nhưng imagePromptEn có cần thủ/người — bỏ hoặc chỉnh narration.`
  }
  return null
}

/**
 * Kiểm tra chất lượng bản nháp — rule-based, không bảo đảm tính khoa học tuyệt đối.
 * Chỉ chạy trong pipeline draft; không tự sửa kịch bản đã duyệt.
 */
export function validateDraftScriptQualityGuard(draft: LlmDraft): void {
  const metaBlob = `${draft.hook} ${draft.title}`
  const ver = falseVerificationClaimError(metaBlob, 'Hook/title')
  if (ver) throw new Error(ver)

  const reelMismatch = offshoreReelTypeMismatchError(draft.scenes)
  if (reelMismatch) throw new Error(reelMismatch)

  for (let i = 0; i < draft.scenes.length; i++) {
    const scene = draft.scenes[i]!
    const blob = `${scene.narration} ${scene.screenText}`

    const v1 = falseVerificationClaimError(blob, `Cảnh ${i + 1}`)
    if (v1) throw new Error(v1)

    const pe = validatePeLineDraftText(blob, `Cảnh ${i + 1}`)
    if (pe) throw new Error(pe)

    const offshore = validateOffshoreDeepDraftText(blob, `Cảnh ${i + 1}`)
    if (offshore) throw new Error(offshore)

    const foamDiag = aquariumFoamDiagnosisError(blob, `Cảnh ${i + 1}`)
    if (foamDiag) throw new Error(foamDiag)

    const maint = narrationVisualMaintenanceMismatch(
      scene.narration,
      scene.screenText,
      scene.visualDescription,
      scene.imagePromptEn,
    )
    if (maint) throw new Error(`Cảnh ${i + 1}: ${maint}`)

    const mech = mechanismCausalAccuracyError(blob, `Cảnh ${i + 1}`)
    if (mech) throw new Error(mech)

    const equipMaint = equipmentMaintenanceProtocolError(
      scene.narration,
      scene.screenText,
      scene.visualDescription,
      scene.imagePromptEn,
    )
    if (equipMaint) throw new Error(`Cảnh ${i + 1}: ${equipMaint}`)

    const peEn = peLineEnglishVisualMismatchError(scene.narration, scene.imagePromptEn, i)
    if (peEn) throw new Error(peEn)

    const align = screenTextNarrationAlignmentError(scene.narration, scene.screenText, i)
    if (align) throw new Error(align)

    const dur = sceneNarrationDurationMismatchError(scene, i)
    if (dur) throw new Error(dur)

    const lateral = lateralLineMisvisualizationError(
      scene.narration,
      scene.visualDescription,
      scene.imagePromptEn,
      i,
    )
    if (lateral) throw new Error(lateral)

    const bio = biologyIllustrationHintError(
      scene.narration,
      scene.visualDescription,
      scene.imagePromptEn,
      i,
    )
    if (bio) throw new Error(bio)

    const micro = simulationPresentedAsMicrographError(scene.imagePromptEn, i)
    if (micro) throw new Error(micro)

    const human = unexpectedHumanInSceneError(scene.visualDescription, scene.imagePromptEn, i)
    if (human) throw new Error(human)
  }

  for (const w of crossSceneCausalDiagnosisWarnings(
    draft.scenes.map((s, i) => ({
      sceneOrder: i + 1,
      narration: s.narration,
      screenText: s.screenText,
    })),
  )) {
    throw new Error(w.sceneOrder ? `Cảnh ${w.sceneOrder}: ${w.message}` : w.message)
  }
}