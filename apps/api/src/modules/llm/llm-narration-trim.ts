import {
  fitNarrationToCharBudget,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  speakingBudgetSeconds,
  type DraftPlan,
} from '@fcs/shared'

/** Vượt tối đa ~2.2s TTS (11 ký tự/s) — chỉ trim ranh giới từ, không nới budget tổng. */
export const NARRATION_TOTAL_SOFT_TRIM_OVERAGE_MAX = 24

const MIN_SCENE_NARRATION_CHARS = 12

function totalNarrationChars(scenes: { narration: string }[]) {
  return scenes.reduce((sum, s) => sum + s.narration.trim().length, 0)
}

export function narrationBudgetForDraft(plan: DraftPlan, sceneCount: number): number {
  return maxNarrationCharsForSpeakingPlan(plan.targetDurationSec, sceneCount)
}

function sceneNarrationCaps(
  draft: { scenes: { narration: string; durationSeconds?: number }[] },
  plan: DraftPlan,
  totalMax: number,
): number[] {
  const n = draft.scenes.length
  const defaultSceneSec = speakingBudgetSeconds(plan.targetDurationSec, n) / n
  const caps: number[] = []
  let charsUsed = 0
  for (let i = 0; i < n; i++) {
    const scene = draft.scenes[i]!
    const declared = scene.durationSeconds
    const slotSec = declared && declared > 0 ? declared : defaultSceneSec
    const remainingTotal = totalMax - charsUsed
    const scenesLeft = n - i
    const shareCap = Math.max(12, Math.floor(remainingTotal / Math.max(1, scenesLeft)))
    caps.push(Math.min(maxNarrationCharsForScene(slotSec), shareCap))
    charsUsed += scene.narration.trim().length
  }
  return caps
}

function trimFromTailScenes(
  draft: { scenes: { narration: string }[] },
  totalMax: number,
  skipFirstScene: boolean,
): boolean {
  const n = draft.scenes.length
  let over = totalNarrationChars(draft.scenes) - totalMax
  if (over <= 0) return true

  const start = skipFirstScene ? n - 1 : n - 1
  const end = skipFirstScene ? 1 : 0

  for (let round = 0; round < n && over > 0; round++) {
    for (let i = start; i >= end && over > 0; i--) {
      const scene = draft.scenes[i]!
      const cur = scene.narration.trim()
      if (cur.length <= MIN_SCENE_NARRATION_CHARS) continue
      const target = Math.max(MIN_SCENE_NARRATION_CHARS, cur.length - over)
      const trimmed = fitNarrationToCharBudget(cur, target)
      if (trimmed.length < cur.length) {
        over -= cur.length - trimmed.length
        scene.narration = trimmed
      }
    }
  }

  return totalNarrationChars(draft.scenes) <= totalMax
}

/**
 * Gemini thường vượt ngân sách tổng vài chục ký tự — cắt nhẹ theo shareCap/duration (giống Fake LLM),
 * ưu tiên cảnh cuối, cảnh 1 chỉ khi cần.
 */
export function trySoftTrimDraftNarrationToBudget(
  draft: { hook: string; scenes: { narration: string; durationSeconds?: number }[] },
  plan: DraftPlan,
): boolean {
  const n = draft.scenes.length
  if (n < 1) return false

  const totalMax = narrationBudgetForDraft(plan, n)
  let total = totalNarrationChars(draft.scenes)
  let over = total - totalMax
  if (over <= 0) return true
  if (over > NARRATION_TOTAL_SOFT_TRIM_OVERAGE_MAX) return false

  const caps = sceneNarrationCaps(draft, plan, totalMax)
  for (let i = 0; i < n; i++) {
    const scene = draft.scenes[i]!
    const cur = scene.narration.trim()
    const cap = caps[i]!
    if (cur.length > cap) {
      scene.narration = fitNarrationToCharBudget(cur, cap)
    }
  }

  if (totalNarrationChars(draft.scenes) <= totalMax) return true
  if (!trimFromTailScenes(draft, totalMax, true)) {
    return trimFromTailScenes(draft, totalMax, false)
  }
  return true
}