import {
  HOOK_MAX_CHARS,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  speakingBudgetSeconds,
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
  type DraftPlan,
} from '@fcs/shared'

const AWKWARD_CTA_PATTERNS: RegExp[] = [
  /anh em thấy.{0,40}thế nào/i,
  /bạn thấy (sao|thế nào)/i,
  /cho (mình|tôi) biết.{0,20}(bên dưới|comment)/i,
  /đừng quên (follow|tim|like)/i,
  /\bfollow (mình|kênh)\b/i,
]

const OVERASSERT_NARRATION_PATTERNS: RegExp[] = [
  /nguyên nhân chính là do/i,
  /chắc chắn (100\s*%|một trăm phần trăm)/i,
  /luôn luôn (đúng|hiệu quả|thành công)/i,
  /tuyệt đối không (sai|thất bại)/i,
]

function totalNarrationChars(draft: { scenes: { narration: string }[] }) {
  return draft.scenes.reduce((sum, scene) => sum + scene.narration.trim().length, 0)
}

function significantWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4)
}

function scenesOverlapTooMuch(a: string, b: string): boolean {
  const wa = new Set(significantWords(a))
  const wb = significantWords(b)
  if (!wa.size || wb.length < 3) return false
  let shared = 0
  for (const w of wb) {
    if (wa.has(w)) shared += 1
  }
  return shared / wb.length >= 0.72
}

export function validateDraftNarrationDuration(
  draft: { hook: string; cta: string; scenes: { narration: string; durationSeconds?: number }[] },
  plan: DraftPlan,
): void {
  const sceneCount = draft.scenes.length
  const totalMax = maxNarrationCharsForSpeakingPlan(plan.targetDurationSec, sceneCount)
  const totalChars = totalNarrationChars(draft)
  if (totalChars > totalMax) {
    throw new Error(
      `Tổng lời thoại ${totalChars} ký tự vượt ngân sách ${totalMax} cho ~${plan.targetDurationSec}s ` +
        `(ước tính ~${VIETNAMESE_NARRATION_CHARS_PER_SEC} ký tự/giây, đã trừ pause giữa cảnh).`,
    )
  }

  const speakBudget = speakingBudgetSeconds(plan.targetDurationSec, sceneCount)
  const defaultSceneSec = speakBudget / sceneCount

  const scene1 = draft.scenes[0]
  const scene1Slot =
    scene1?.durationSeconds && scene1.durationSeconds > 0 ? scene1.durationSeconds : defaultSceneSec
  const hookCap = Math.min(HOOK_MAX_CHARS, maxNarrationCharsForScene(scene1Slot))
  const hookLen = draft.hook.trim().length
  if (hookLen > hookCap) {
    throw new Error(
      `Hook ${hookLen} ký tự — tối đa ${hookCap} (hook ≤ cảnh 1, ~${scene1Slot.toFixed(1)}s).`,
    )
  }

  let charsUsed = 0
  for (let i = 0; i < sceneCount; i++) {
    const scene = draft.scenes[i]!
    const declared = scene.durationSeconds
    const slotSec = declared && declared > 0 ? declared : defaultSceneSec
    const remainingTotal = totalMax - charsUsed
    const scenesLeft = sceneCount - i
    const shareCap = Math.max(12, Math.floor(remainingTotal / Math.max(1, scenesLeft)))
    const sceneMax = Math.min(maxNarrationCharsForScene(slotSec), shareCap)
    const len = scene.narration.trim().length
    if (len > sceneMax) {
      const label = declared ? `durationSeconds=${declared}` : `~${slotSec.toFixed(1)}s (ước lượng)`
      throw new Error(
        `Cảnh ${i + 1}: lời thoại ${len} ký tự vượt ngân sách ${sceneMax} cho ${label}.`,
      )
    }
    charsUsed += len
    if (i > 0 && scenesOverlapTooMuch(draft.scenes[i - 1]!.narration, scene.narration)) {
      throw new Error(`Cảnh ${i + 1} lặp nội dung gần giống cảnh trước — mỗi cảnh chỉ một ý.`)
    }
    if (i >= 1) {
      for (const pattern of OVERASSERT_NARRATION_PATTERNS) {
        if (pattern.test(scene.narration)) {
          throw new Error(`Cảnh ${i + 1}: giải thích khẳng định quá mức — dùng “thường”, “có thể”, “nhiều khi”.`)
        }
      }
    }
  }

  const cta = draft.cta.trim()
  for (const pattern of AWKWARD_CTA_PATTERNS) {
    if (pattern.test(cta)) {
      throw new Error('CTA gượng — nêu hành động liên quan chủ đề, tránh hỏi “thế nào”/kéo tương tác.')
    }
  }
}