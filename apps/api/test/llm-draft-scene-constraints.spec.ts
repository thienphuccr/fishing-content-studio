import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'
import { resolveDraftSceneConstraints } from '../src/modules/llm/llm-draft-plan'
import { MAX_DRAFT_SCENES, MIN_DRAFT_SCENES } from '../src/modules/llm/llm.types'

describe('resolveDraftSceneConstraints', () => {
  it('manual ~30s matches sceneCountBounds 6–7', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30, maxScenes: 7 })
    const c = resolveDraftSceneConstraints(plan, 'manual')
    expect(c).toMatchObject({ minScenes: 6, maxScenes: 7, targetDurationSec: 30 })
  })

  it('auto uses global MIN/MAX draft scenes', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const c = resolveDraftSceneConstraints(plan, 'auto')
    expect(c.minScenes).toBe(MIN_DRAFT_SCENES)
    expect(c.maxScenes).toBe(MAX_DRAFT_SCENES)
  })

  it('manual prompt states mandatory scene count from plan', () => {
    const prompt = buildScriptDraftPrompt({
      topic: 'Test',
      targetDurationSec: 30,
      maxScenes: 7,
      durationMode: 'manual',
    })
    expect(prompt).toMatch(/BẮT BUỘC.*scenes.*6.*7/s)
    expect(prompt).not.toMatch(/không ép số cảnh/)
  })

  it('auto prompt uses 3–15 scene range', () => {
    const prompt = buildScriptDraftPrompt({
      topic: 'Test',
      durationMode: 'auto',
    })
    expect(prompt).toMatch(/BẮT BUỘC.*scenes.*3.*15/s)
  })
})