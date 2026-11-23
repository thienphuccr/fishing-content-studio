import {
  HOOK_MAX_CHARS,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  speakingBudgetSeconds,
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
  type DraftPlan,
} from '@fcs/shared'

export type DraftNarrationBudgetSummary = {
  totalMaxChars: number
  speakingSeconds: number
  sceneCount: number
  charsPerSec: number
}

export type SceneNarrationBudget = {
  sceneNumber: number
  targetMaxChars: number
  role: 'hook_beat' | 'explain' | 'close'
}

/** Khớp resolveDraftPlan.maxNarrationChars khi sceneCount = plan.targetSceneCount. */
export function resolveDraftNarrationBudget(plan: DraftPlan, sceneCount: number): DraftNarrationBudgetSummary {
  const n = Math.max(1, Math.round(sceneCount))
  return {
    totalMaxChars: maxNarrationCharsForSpeakingPlan(plan.targetDurationSec, n),
    speakingSeconds: speakingBudgetSeconds(plan.targetDurationSec, n),
    sceneCount: n,
    charsPerSec: VIETNAMESE_NARRATION_CHARS_PER_SEC,
  }
}

/**
 * Phân bổ mục tiêu ký tự/cảnh cho prompt & schema — chỉ hướng dẫn, không trim/validate cứng.
 * Cảnh 1 ngắn; giữa đủ chỗ giải thích; cảnh cuối gọn.
 */
export function allocateSceneNarrationBudgets(plan: DraftPlan, sceneCount: number): SceneNarrationBudget[] {
  const n = Math.max(1, Math.round(sceneCount))
  const totalMax = maxNarrationCharsForSpeakingPlan(plan.targetDurationSec, n)
  const speakSec = speakingBudgetSeconds(plan.targetDurationSec, n)
  const avgSpeakSec = speakSec / n

  const multipliers = Array.from({ length: n }, (_, i) => {
    if (i === 0) return 0.72
    if (i === n - 1) return 0.88
    return 1.06
  })
  const multSum = multipliers.reduce((a, b) => a + b, 0)

  let slots = multipliers.map((m) => Math.floor((totalMax * m) / multSum))
  let sum = slots.reduce((a, b) => a + b, 0)
  let remainder = totalMax - sum
  const midStart = Math.min(1, n - 2)
  const midEnd = Math.max(0, n - 2)
  let cursor = midStart
  while (remainder > 0 && n > 1) {
    const idx = cursor <= midEnd ? cursor : midStart
    slots[idx]! += 1
    remainder -= 1
    cursor = idx + 1
    if (cursor > midEnd) cursor = midStart
  }

  return slots.map((rawCap, i) => {
    const slotSec = i === 0 ? Math.min(4, Math.max(3, avgSpeakSec)) : avgSpeakSec
    const durationCap = maxNarrationCharsForScene(slotSec)
    const role: SceneNarrationBudget['role'] = i === 0 ? 'hook_beat' : i === n - 1 ? 'close' : 'explain'
    const targetMaxChars =
      role === 'hook_beat'
        ? Math.min(durationCap, Math.max(28, Math.min(rawCap, HOOK_MAX_CHARS + 8)))
        : Math.min(durationCap, Math.max(role === 'close' ? 30 : 32, rawCap))
    return { sceneNumber: i + 1, targetMaxChars, role }
  })
}

export function narrationBudgetTotalsForScenes(
  plan: DraftPlan,
  sceneCount: number,
): { sumSceneTargets: number; totalMaxChars: number } {
  const budgets = allocateSceneNarrationBudgets(plan, sceneCount)
  return {
    sumSceneTargets: budgets.reduce((a, b) => a + b.targetMaxChars, 0),
    totalMaxChars: resolveDraftNarrationBudget(plan, sceneCount).totalMaxChars,
  }
}

export type GeminiNarrationSchemaHints = {
  totalMaxChars: number
  scene1MaxChars: number
  typicalSceneMaxChars: number
  hookMaxChars: number
}

export function geminiNarrationSchemaHints(plan: DraftPlan, sceneCount: number): GeminiNarrationSchemaHints {
  const budgets = allocateSceneNarrationBudgets(plan, sceneCount)
  const scene1 = budgets[0]?.targetMaxChars ?? HOOK_MAX_CHARS
  const middle = budgets.filter((b) => b.role === 'explain')
  const typical =
    middle.length > 0
      ? Math.round(middle.reduce((a, b) => a + b.targetMaxChars, 0) / middle.length)
      : scene1
  return {
    totalMaxChars: resolveDraftNarrationBudget(plan, sceneCount).totalMaxChars,
    scene1MaxChars: scene1,
    typicalSceneMaxChars: typical,
    hookMaxChars: HOOK_MAX_CHARS,
  }
}

const ROLE_LABEL_VI: Record<SceneNarrationBudget['role'], string> = {
  hook_beat: 'mở / tò mò',
  explain: 'giải thích',
  close: 'kết / ý mới gọn',
}

export function draftNarrationBudgetBlock(plan: DraftPlan, sceneCount: number): string {
  const { totalMaxChars, speakingSeconds, charsPerSec } = resolveDraftNarrationBudget(plan, sceneCount)
  const budgets = allocateSceneNarrationBudgets(plan, sceneCount)
  const softCeiling = Math.round(totalMaxChars * 1.08)
  const perSceneLines = budgets
    .map(
      (b) =>
        `  · Cảnh ${b.sceneNumber} (${ROLE_LABEL_VI[b.role]}): mục tiêu ≤${b.targetMaxChars} ký tự narration (linh hoạt ±vài ký tự nếu câu tự nhiên).`,
    )
    .join('\n')

  return `Chi tiết ngân sách (khớp DraftPlan, TTS vi-VN ~${charsPerSec} ký tự/giây, trừ nghỉ ~0.3s giữa ${sceneCount} cảnh):
- Tổng narration (chỉ scenes[].narration): ≤${totalMaxChars} ký tự — ~${speakingSeconds.toFixed(1)}s đọc + nghỉ → ~${plan.targetDurationSec}s. Trần mềm ~${softCeiling} ký tự.
- hook metadata: ≤${HOOK_MAX_CHARS} ký tự — không tính vào tổng narration scenes.
- Phân bổ từng cảnh (mỗi cảnh 1 beat, 1–2 câu):
${perSceneLines}`
}

/** maxLength Gemini schema — cùng công thức mục tiêu; SDK có field maxLength (chuỗi). */
export function geminiPerSceneNarrationMaxLength(plan: DraftPlan, sceneCount: number): number {
  const budgets = allocateSceneNarrationBudgets(plan, sceneCount)
  const total = resolveDraftNarrationBudget(plan, sceneCount).totalMaxChars
  const maxTarget = Math.max(...budgets.map((b) => b.targetMaxChars))
  const fairCap = Math.ceil(total / Math.max(1, sceneCount)) + 2
  return Math.min(maxTarget, fairCap, maxNarrationCharsForScene(5))
}