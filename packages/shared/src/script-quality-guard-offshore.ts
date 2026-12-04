/**
 * Quality guard — kỹ thuật câu biển/ngâm sâu (rule-based, không hardcode video cụ thể).
 */

const OFFSHORE_CTX =
  /biển|ngâm|tàu câu|boong|độ sâu|ngoài khơi|câu biển|thả sâu|tầng sâu|\d+\s*[-–]?\s*\d+\s*m/i

const HEDGE = /có thể|thường|đôi khi|một phần|tùy|phụ thuộc/i

const VN_HORIZONTAL = /máy (câu )?ngang/i
const VN_SPINNING_MACHINE = /máy (câu )?đứng|máy quay (tay |đứng)/i
const EN_SPINNING_REEL = /\b(spinning reel|fixed[- ]spool reel)\b/i
const EN_CONVENTIONAL_REEL =
  /\b(saltwater conventional|conventional overhead|overhead reel|baitcast(?:ing)? reel)\b/i

export function draftLooksOffshoreDeep(blob: string): boolean {
  return OFFSHORE_CTX.test(blob)
}

/** «Dòng nước ngầm» dễ hiểu nhầm với nước ngầm đất — trên biển nên dùng dòng chảy tầng sâu. */
export function deepSeaUndergroundCurrentTermError(text: string, context: string): string | null {
  const t = text.trim()
  if (!draftLooksOffshoreDeep(t) || !/dòng nước ngầm/i.test(t)) return null
  return `${context}: tránh «dòng nước ngầm» — dùng «dòng chảy dưới nước» hoặc «dòng chảy ở tầng sâu»; không khẳng định luôn xảy ra (có thể/thường).`
}

/** Thu dây: tránh gán sai tác dụng chống xoắn trục/spool máy câu. */
export function reelSpindleAntiTwistClaimError(text: string, context: string): string | null {
  if (!/(thu dây|kéo dây|thu lên)/i.test(text)) return null
  if (!/(xoắn|trục chính|spindle|line twist)/i.test(text)) return null
  if (/(tránh|hạn chế).{0,20}(xoắn dây|line twist)/i.test(text) && HEDGE.test(text)) return null
  return `${context}: thu dây từ độ sâu — nhấn quay tay đều, giữ lực căng phù hợp, tránh chùng; không gán «tránh xoắn trục chính» cho nhịp quay thông thường.`
}

/** Máy ngang (VN) ↔ spinning reel (EN) là mâu thuẫn — máy đứng mới là spinning. */
export function offshoreReelTerminologyMismatchError(
  scene: { visualDescription: string; imagePromptEn: string; narration: string },
  sceneIndex: number,
): string | null {
  const vis = `${scene.visualDescription} ${scene.narration}`
  const en = scene.imagePromptEn
  if (VN_HORIZONTAL.test(vis) && EN_SPINNING_REEL.test(en)) {
    return `Cảnh ${sceneIndex + 1}: máy ngang = conventional/overhead (saltwater conventional overhead reel) — không dùng spinning reel / fixed spool.`
  }
  if (VN_SPINNING_MACHINE.test(vis) && EN_CONVENTIONAL_REEL.test(en) && !EN_SPINNING_REEL.test(en)) {
    return `Cảnh ${sceneIndex + 1}: máy đứng = spinning reel — không gán conventional/overhead/baitcaster khi sceneVisual ghi máy đứng.`
  }
  return null
}

/** Không trộn hai loại máy trong cùng video offshore. */
export function offshoreReelTypeMismatchError(
  scenes: Array<{ visualDescription: string; imagePromptEn: string; narration: string }>,
): string | null {
  const blob = scenes.map((s) => `${s.visualDescription} ${s.imagePromptEn} ${s.narration}`).join(' ')
  if (!draftLooksOffshoreDeep(blob)) return null

  for (let i = 0; i < scenes.length; i++) {
    const term = offshoreReelTerminologyMismatchError(scenes[i]!, i)
    if (term) return term
  }

  const vnHoriz = VN_HORIZONTAL.test(blob)
  const vnSpin = VN_SPINNING_MACHINE.test(blob)
  if (vnHoriz && vnSpin) {
    return 'Thiết bị: không trộn máy ngang (conventional/overhead) và máy đứng (spinning) trong cùng video — chọn một loại khớp VISUAL_BIBLE.'
  }
  return null
}

export function validateOffshoreDeepDraftText(text: string, context: string): string | null {
  return (
    deepSeaUndergroundCurrentTermError(text, context) ??
    reelSpindleAntiTwistClaimError(text, context) ??
    null
  )
}