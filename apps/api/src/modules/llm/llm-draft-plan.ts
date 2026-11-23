import {
  absoluteMaxDraftTimelineSec,
  clampDuration,
  DEFAULT_TARGET_DURATION_SEC,
  estimateDraftTimelineSeconds,
  resolveDraftPlan,
  sceneCountBounds,
  type DraftDurationMode,
  type DraftPlan,
} from '@fcs/shared'
import { MAX_DRAFT_SCENES, MIN_DRAFT_SCENES, type LlmDraft } from './llm.types'

export type ParseScriptDraftOptions = {
  plan: DraftPlan
  durationMode?: DraftDurationMode
}

export type DraftSceneConstraints = {
  minScenes: number
  maxScenes: number
  targetSceneCount: number
  durationMode: DraftDurationMode
  targetDurationSec: number
}

/** Cùng logic với validateDraftAgainstPlan — dùng cho prompt và Gemini responseSchema. */
export function resolveDraftSceneConstraints(
  plan: DraftPlan,
  durationMode: DraftDurationMode,
): DraftSceneConstraints {
  if (durationMode === 'auto') {
    return {
      minScenes: MIN_DRAFT_SCENES,
      maxScenes: MAX_DRAFT_SCENES,
      targetSceneCount: plan.targetSceneCount,
      durationMode,
      targetDurationSec: plan.targetDurationSec,
    }
  }
  const boundsTarget = clampDuration(plan.targetDurationSec)
  const { min, max } = sceneCountBounds(boundsTarget)
  const maxAllowed = Math.min(plan.maxScenes, max)
  return {
    minScenes: min,
    maxScenes: maxAllowed,
    targetSceneCount: plan.targetSceneCount,
    durationMode,
    targetDurationSec: boundsTarget,
  }
}

export function resolveParseContext(planOrOptions?: DraftPlan | ParseScriptDraftOptions) {
  if (planOrOptions && 'plan' in planOrOptions) {
    return {
      plan: planOrOptions.plan,
      durationMode: planOrOptions.durationMode ?? ('manual' satisfies DraftDurationMode),
    }
  }
  const plan = planOrOptions ?? resolveDraftPlan({ targetDurationSec: DEFAULT_TARGET_DURATION_SEC })
  return { plan, durationMode: 'manual' as DraftDurationMode }
}

export function validateDraftAgainstPlan(draft: LlmDraft, plan: DraftPlan, durationMode: DraftDurationMode) {
  const timeline = estimateDraftTimelineSeconds(draft.scenes)
  if (timeline > absoluteMaxDraftTimelineSec()) {
    throw new Error(
      `Tổng thời lượng ước tính ~${timeline.toFixed(1)}s vượt giới hạn render ${absoluteMaxDraftTimelineSec()}s.`,
    )
  }

  const constraints = resolveDraftSceneConstraints(plan, durationMode)
  const n = draft.scenes.length
  if (n < constraints.minScenes || n > constraints.maxScenes) {
    const suffix =
      durationMode === 'auto'
        ? ''
        : ` (gợi ý cho ~${constraints.targetDurationSec}s)`
    throw new Error(
      `Số cảnh (${n}) phải trong ${constraints.minScenes}–${constraints.maxScenes}${suffix}.`,
    )
  }
}