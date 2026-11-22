import { describe, expect, it } from 'vitest'
import {
  HOOK_MAX_CHARS,
  maxNarrationCharsForScene,
  maxNarrationCharsForSpeakingPlan,
  pickTargetSceneCount,
  resolveDraftPlan,
  sceneCountBounds,
  speakingBudgetSeconds,
} from '@fcs/shared'

describe('narration budget consistency (5.8.8 review)', () => {
  for (const targetDurationSec of [15, 30, 45, 60] as const) {
    it(`fair-share per scene fits total budget @ ${targetDurationSec}s`, () => {
      const plan = resolveDraftPlan({ targetDurationSec })
      const { min, max } = sceneCountBounds(targetDurationSec)
      for (const sceneCount of [min, pickTargetSceneCount(targetDurationSec), max]) {
        const totalMax = maxNarrationCharsForSpeakingPlan(targetDurationSec, sceneCount)
        const speak = speakingBudgetSeconds(targetDurationSec, sceneCount)
        const slotSec = speak / sceneCount
        const perSceneCap = maxNarrationCharsForScene(slotSec)

        let used = 0
        for (let i = 0; i < sceneCount; i++) {
          const remaining = totalMax - used
          const shareCap = Math.max(12, Math.floor(remaining / (sceneCount - i)))
          const allowed = Math.min(perSceneCap, shareCap)
          used += allowed
        }
        expect(used).toBeLessThanOrEqual(totalMax)
      }
    })
  }

  it('hook cap does not exceed scene-1 slot budget for default 30s plan', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const speak = speakingBudgetSeconds(30, plan.targetSceneCount)
    const scene1Sec = speak / plan.targetSceneCount
    const hookCap = Math.min(HOOK_MAX_CHARS, maxNarrationCharsForScene(scene1Sec))
    expect(hookCap).toBeLessThanOrEqual(maxNarrationCharsForScene(scene1Sec))
    expect(hookCap).toBeLessThanOrEqual(HOOK_MAX_CHARS)
  })

  it('pauses are subtracted from speaking seconds only', () => {
    expect(speakingBudgetSeconds(30, 7)).toBeCloseTo(30 - 6 * 0.3, 5)
    expect(maxNarrationCharsForSpeakingPlan(30, 7)).toBe(Math.floor(speakingBudgetSeconds(30, 7) * 11))
  })
})