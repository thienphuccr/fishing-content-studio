import {
  HOOK_MAX_CHARS,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  speakingBudgetSeconds,
  type DraftPlan,
} from '@fcs/shared'

const MIN_SCENE_SEC = 1
const MAX_SCENE_SEC = 15
const DURATION_SLACK_LOW = 5
const DURATION_SLACK_HIGH = 12

type SceneSlice = { narration: string; durationSeconds?: number }

function totalNarrationChars(scenes: SceneSlice[]) {
  return scenes.reduce((sum, s) => sum + s.narration.trim().length, 0)
}

function shareCapsForDraft(scenes: SceneSlice[], totalMax: number): number[] {
  const caps: number[] = []
  let charsUsed = 0
  const n = scenes.length
  for (let i = 0; i < n; i++) {
    const remainingTotal = totalMax - charsUsed
    const scenesLeft = n - i
    caps.push(Math.max(12, Math.floor(remainingTotal / Math.max(1, scenesLeft))))
    charsUsed += scenes[i]!.narration.trim().length
  }
  return caps
}

function sceneMaxChars(slotSec: number, shareCap: number): number {
  return Math.min(maxNarrationCharsForScene(slotSec), shareCap)
}

function minSecondsForHook(hookLen: number): number | null {
  if (hookLen <= 0) return MIN_SCENE_SEC
  for (let s = MIN_SCENE_SEC; s <= MAX_SCENE_SEC; s++) {
    const cap = Math.min(HOOK_MAX_CHARS, maxNarrationCharsForScene(s))
    if (hookLen <= cap) return s
  }
  return null
}

/** Giây tối thiểu để narration + shareCap cùng pass (không sửa chữ). */
export function minSecondsForSceneNarration(len: number, shareCap: number): number | null {
  if (len <= 0) return MIN_SCENE_SEC
  if (shareCap < len) return null
  for (let s = MIN_SCENE_SEC; s <= MAX_SCENE_SEC; s++) {
    if (sceneMaxChars(s, shareCap) >= len) return s
  }
  return null
}

function defaultSceneSeconds(plan: DraftPlan, sceneCount: number): number {
  const speak = speakingBudgetSeconds(plan.targetDurationSec, sceneCount)
  return Math.max(MIN_SCENE_SEC, Math.min(MAX_SCENE_SEC, Math.round(speak / sceneCount)))
}

function readDurations(scenes: SceneSlice[], plan: DraftPlan): number[] {
  const fallback = defaultSceneSeconds(plan, scenes.length)
  return scenes.map((s) => {
    const d = s.durationSeconds
    return d && d > 0 ? Math.min(MAX_SCENE_SEC, Math.max(MIN_SCENE_SEC, Math.round(d))) : fallback
  })
}

function totalDurationWithinTarget(sum: number, targetDurationSec: number): boolean {
  return sum >= targetDurationSec - DURATION_SLACK_LOW && sum <= targetDurationSec + DURATION_SLACK_HIGH
}

/**
 * Phân bổ lại durationSeconds giữa các cảnh (deterministic) để pass kiểm tra per-scene
 * mà không đổi lời thoại / metadata. Trả false nếu không an toàn.
 */
export function tryReconcileSceneDurations(
  draft: { hook: string; scenes: SceneSlice[] },
  plan: DraftPlan,
): boolean {
  const n = draft.scenes.length
  if (n < 1) return false

  const totalMax = maxNarrationCharsForSpeakingPlan(plan.targetDurationSec, n)
  if (totalNarrationChars(draft.scenes) > totalMax) return false

  const shareCaps = shareCapsForDraft(draft.scenes, totalMax)
  let durations = readDurations(draft.scenes, plan)
  const sum0 = durations.reduce((a, b) => a + b, 0)
  if (!totalDurationWithinTarget(sum0, plan.targetDurationSec)) return false

  const hookLen = draft.hook.trim().length
  const minHookSec = minSecondsForHook(hookLen)
  if (minHookSec == null) return false

  const minSec: number[] = []
  for (let i = 0; i < n; i++) {
    const len = draft.scenes[i]!.narration.trim().length
    const need = minSecondsForSceneNarration(len, shareCaps[i]!)
    if (need == null) return false
    minSec.push(i === 0 ? Math.max(need, minHookSec) : need)
  }

  for (let iter = 0; iter < n * MAX_SCENE_SEC * 4; iter++) {
    let missing = false
    for (let i = 0; i < n; i++) {
      if (durations[i]! < minSec[i]!) missing = true
    }
    if (!missing) break

    const over = durations.map((d, i) => d - minSec[i]!)
    const deficits = durations.map((d, i) => Math.max(0, minSec[i]! - d))

    const needy = deficits
      .map((def, i) => ({ i, def }))
      .filter((x) => x.def > 0)
      .sort((a, b) => b.def - a.def)

    if (!needy.length) return false

    const { i: needI } = needy[0]!
    const donors = over
      .map((surplus, j) => ({ j, surplus }))
      .filter((x) => x.surplus > 0 && x.j !== needI)
      .sort((a, b) => b.surplus - a.surplus)

    if (!donors.length) return false

    const d = donors[0]!
    durations = durations.slice()
    durations[needI]! += 1
    durations[d.j]! -= 1
    if (durations[d.j]! < MIN_SCENE_SEC) return false
    minSec[0] = Math.max(minSec[0]!, minHookSec)
  }

  for (let i = 0; i < n; i++) {
    if (durations[i]! < minSec[i]!) return false
    const len = draft.scenes[i]!.narration.trim().length
    if (sceneMaxChars(durations[i]!, shareCaps[i]!) < len) return false
  }

  const sum1 = durations.reduce((a, b) => a + b, 0)
  if (sum1 !== sum0 || !totalDurationWithinTarget(sum1, plan.targetDurationSec)) return false

  const hookCapFinal = Math.min(HOOK_MAX_CHARS, maxNarrationCharsForScene(durations[0]!))
  if (hookLen > hookCapFinal) return false

  for (let i = 0; i < n; i++) {
    draft.scenes[i]!.durationSeconds = durations[i]
  }
  return true
}