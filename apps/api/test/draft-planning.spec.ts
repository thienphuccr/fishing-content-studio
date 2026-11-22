import { describe, expect, it } from 'vitest'
import { pickTargetSceneCount, resolveDraftPlan, sceneCountBounds } from '@fcs/shared'

describe('draft planning', () => {
  it('maps duration bands to scene ranges', () => {
    expect(sceneCountBounds(15)).toEqual({ min: 3, max: 4 })
    expect(sceneCountBounds(30)).toEqual({ min: 6, max: 7 })
    expect(sceneCountBounds(45)).toEqual({ min: 9, max: 10 })
    expect(sceneCountBounds(60)).toEqual({ min: 12, max: 14 })
  })

  it('defaults to 30s and ~7 scenes', () => {
    const plan = resolveDraftPlan({})
    expect(plan.targetDurationSec).toBe(30)
    expect(plan.targetSceneCount).toBe(7)
    expect(plan.visualStyle).toBe('CINEMATIC_3D')
  })

  it('prefers REALISTIC for gear category', () => {
    const plan = resolveDraftPlan({ category: 'FISHING_GEAR' })
    expect(plan.visualStyle).toBe('REALISTIC')
  })

  it('respects maxScenes cap within band', () => {
    expect(pickTargetSceneCount(45, 9)).toBe(9)
    expect(pickTargetSceneCount(45, 20)).toBe(10)
  })
})