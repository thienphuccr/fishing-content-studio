import { describe, expect, it } from 'vitest'
import { pickTargetSceneCount, resolveDraftPlan, sceneCountBounds } from '@fcs/shared'

describe('draft planning', () => {
  it('maps duration bands to scene ranges', () => {
    expect(sceneCountBounds(18)).toEqual({ min: 4, max: 6 })
    expect(sceneCountBounds(25)).toEqual({ min: 6, max: 8 })
    expect(sceneCountBounds(40)).toEqual({ min: 8, max: 12 })
    expect(sceneCountBounds(55)).toEqual({ min: 10, max: 15 })
  })

  it('defaults to 30s and ~8 scenes', () => {
    const plan = resolveDraftPlan({})
    expect(plan.targetDurationSec).toBe(30)
    expect(plan.targetSceneCount).toBe(8)
    expect(plan.visualStyle).toBe('CINEMATIC_3D')
  })

  it('prefers REALISTIC for gear category', () => {
    const plan = resolveDraftPlan({ category: 'FISHING_GEAR' })
    expect(plan.visualStyle).toBe('REALISTIC')
  })

  it('respects maxScenes cap within band', () => {
    expect(pickTargetSceneCount(45, 9)).toBe(9)
    expect(pickTargetSceneCount(45, 20)).toBe(12)
  })
})