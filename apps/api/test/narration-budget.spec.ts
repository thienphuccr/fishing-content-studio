import { describe, expect, it } from 'vitest'
import {
  HOOK_MAX_CHARS,
  maxNarrationCharsForDuration,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  pickTargetSceneCount,
  resolveDraftPlan,
  speakingBudgetSeconds,
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
} from '@fcs/shared'

describe('narration budget (5.8.8)', () => {
  it('uses conservative chars/sec and pause between scenes', () => {
    expect(VIETNAMESE_NARRATION_CHARS_PER_SEC).toBe(11)
    const scenes = pickTargetSceneCount(30)
    const speak = speakingBudgetSeconds(30, scenes)
    expect(speak).toBeLessThan(30)
    expect(maxNarrationCharsForSpeakingPlan(30, scenes)).toBe(Math.floor(speak * VIETNAMESE_NARRATION_CHARS_PER_SEC))
  })

  it('scales plan max chars with target scene count', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(plan.maxNarrationChars).toBe(maxNarrationCharsForDuration(30, plan.targetSceneCount))
    expect(plan.maxNarrationChars).toBeLessThan(400)
  })

  it('caps per-scene chars by durationSeconds', () => {
    expect(maxNarrationCharsForScene(4)).toBeLessThanOrEqual(46)
    expect(maxNarrationCharsForScene(5)).toBeGreaterThan(maxNarrationCharsForScene(3))
  })

  it('hook max is tight for 2–3s opening', () => {
    expect(HOOK_MAX_CHARS).toBeLessThanOrEqual(52)
  })
})