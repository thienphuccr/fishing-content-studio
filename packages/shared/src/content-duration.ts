import { clampDuration, SCRIPT_RENDER_MAX_TOTAL_SEC } from './draft-planning'
import { INTER_SCENE_PAUSE_SEC, VIETNAMESE_NARRATION_CHARS_PER_SEC, estimateSpeechSecondsFromChars } from './narration-budget'

export type DraftDurationMode = 'auto' | 'manual'

/** Khớp render `MAX_SCENE_DURATION_SEC`. */
export const DRAFT_SCENE_DURATION_MIN_SEC = 2
export const DRAFT_SCENE_DURATION_MAX_SEC = 30

const SPEECH_TAIL_PAD = 1.06

export function estimateSceneDurationSecondsFromNarration(narration: string): number {
  const chars = narration.trim().length
  if (chars <= 0) return DRAFT_SCENE_DURATION_MIN_SEC
  const speech = estimateSpeechSecondsFromChars(chars) * SPEECH_TAIL_PAD
  return Math.min(
    DRAFT_SCENE_DURATION_MAX_SEC,
    Math.max(DRAFT_SCENE_DURATION_MIN_SEC, Math.ceil(speech)),
  )
}

export function estimatedSpeechSecondsForNarration(narration: string): number {
  return estimateSpeechSecondsFromChars(narration.trim().length)
}

export function estimateDraftTimelineSeconds(scenes: { durationSeconds?: number }[]): number {
  const n = scenes.length
  if (n === 0) return 0
  const sum = scenes.reduce(
    (acc, scene) => acc + (scene.durationSeconds ?? DRAFT_SCENE_DURATION_MIN_SEC),
    0,
  )
  return sum + Math.max(0, n - 1) * INTER_SCENE_PAUSE_SEC
}

/** Manual: mục tiêu là hướng dẫn, không phải trần cứng. */
export function manualTargetSlackSec(targetDurationSec: number): number {
  const t = clampDuration(targetDurationSec)
  return Math.max(12, Math.round(t * 0.25))
}

export function absoluteMaxDraftTimelineSec(): number {
  return SCRIPT_RENDER_MAX_TOTAL_SEC
}

export { VIETNAMESE_NARRATION_CHARS_PER_SEC }