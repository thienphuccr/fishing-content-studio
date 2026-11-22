import {
  defaultVisualStyleForPillar,
  isVisualStyle,
  type VisualStyle,
} from './visual-styles'

export const DEFAULT_TARGET_DURATION_SEC = 30
export const ABSOLUTE_MAX_SCENES = 15
export const SCRIPT_RENDER_MAX_TOTAL_SEC = 120
export const IMAGE_MAX_PER_SCRIPT_PER_DAY = 20

export type DraftPlan = {
  targetDurationSec: number
  maxScenes: number
  visualStyle: VisualStyle
  sceneMin: number
  sceneMax: number
  targetSceneCount: number
  maxNarrationChars: number
}

export type DraftPlanInput = {
  targetDurationSec?: number
  maxScenes?: number
  visualStyle?: string
  pillar?: string
  category?: string
}

/** Tham chiếu ~4–5s/cảnh; dải linh hoạt theo tổng thời lượng (5.8.6). */
export function sceneCountBounds(durationSec: number): { min: number; max: number } {
  const d = clampDuration(durationSec)
  if (d <= 18) return { min: 3, max: 4 }
  if (d <= 32) return { min: 6, max: 7 }
  if (d <= 47) return { min: 9, max: 10 }
  return { min: 12, max: 14 }
}

export function pickTargetSceneCount(durationSec: number, maxScenes?: number): number {
  const d = clampDuration(durationSec)
  const { min, max } = sceneCountBounds(d)
  const byPace = Math.round(d / 4.5)
  let count = Math.min(max, Math.max(min, byPace))
  if (maxScenes != null && Number.isFinite(maxScenes)) {
    count = Math.min(count, Math.max(min, Math.round(maxScenes)))
  }
  return count
}

export function maxNarrationCharsForDuration(durationSec: number): number {
  const d = clampDuration(durationSec)
  return Math.min(2200, Math.round(d * 24))
}

export function resolveDraftPlan(input: DraftPlanInput = {}): DraftPlan {
  const targetDurationSec = clampDuration(input.targetDurationSec ?? DEFAULT_TARGET_DURATION_SEC)
  const { min, max } = sceneCountBounds(targetDurationSec)
  const maxScenes = Math.min(ABSOLUTE_MAX_SCENES, Math.max(min, input.maxScenes ?? max))
  const visualStyle =
    input.visualStyle && isVisualStyle(input.visualStyle)
      ? input.visualStyle
      : defaultVisualStyleForPillar(input.pillar, input.category)
  const targetSceneCount = pickTargetSceneCount(targetDurationSec, maxScenes)
  return {
    targetDurationSec,
    maxScenes,
    visualStyle,
    sceneMin: min,
    sceneMax: max,
    targetSceneCount,
    maxNarrationChars: maxNarrationCharsForDuration(targetDurationSec),
  }
}

export function clampDuration(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TARGET_DURATION_SEC
  return Math.min(60, Math.max(15, Math.round(value)))
}

export type DraftPlanPreview = {
  targetDurationSec: number
  sceneCount: number
  sceneRange: { min: number; max: number }
  visualStyle: VisualStyle
  estimatedAiImages: number
  imageQuotaNote: string
}

export function previewDraftPlan(input: DraftPlanInput): DraftPlanPreview {
  const plan = resolveDraftPlan(input)
  const quotaWarn =
    plan.targetSceneCount > IMAGE_MAX_PER_SCRIPT_PER_DAY
      ? `Vượt quota ảnh/ngày (${IMAGE_MAX_PER_SCRIPT_PER_DAY}/kịch bản). Tạo ảnh cần nhiều ngày hoặc giảm cảnh.`
      : plan.targetSceneCount > 8
        ? `Render tối đa ${SCRIPT_RENDER_MAX_TOTAL_SEC}s — kiểm tra duration từng cảnh trước dựng.`
        : ''
  return {
    targetDurationSec: plan.targetDurationSec,
    sceneCount: plan.targetSceneCount,
    sceneRange: { min: plan.sceneMin, max: plan.sceneMax },
    visualStyle: plan.visualStyle,
    estimatedAiImages: plan.targetSceneCount,
    imageQuotaNote: quotaWarn,
  }
}