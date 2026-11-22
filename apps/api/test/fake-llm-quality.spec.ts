import { describe, expect, it } from 'vitest'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { isNarrationFillerPattern } from '../src/modules/llm/llm-narration-quality'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { resolveDraftPlan } from '@fcs/shared'

describe('Fake LLM script quality (5.8.6)', () => {
  it('does not emit filler narrations for 30s draft', () => {
    const raw = buildFakeDraft({ topic: 'câu mực đêm ven bờ', targetDurationSec: 30 })
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const draft = parseScriptDraft(raw, plan)
    for (const scene of draft.scenes) {
      expect(isNarrationFillerPattern(scene.narration)).toBe(false)
    }
    expect(draft.hashtags.length).toBeGreaterThanOrEqual(3)
    expect(draft.hashtags.length).toBeLessThanOrEqual(5)
  })

  it('maps duration targets to scene bands', () => {
    for (const duration of [15, 30, 45, 60] as const) {
      const plan = resolveDraftPlan({ targetDurationSec: duration })
      const raw = buildFakeDraft({ topic: 'kiểm tra ao', targetDurationSec: duration })
      const draft = parseScriptDraft(raw, plan)
      expect(draft.scenes.length).toBeGreaterThanOrEqual(plan.sceneMin)
      expect(draft.scenes.length).toBeLessThanOrEqual(plan.sceneMax)
    }
  })
})