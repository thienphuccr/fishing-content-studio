import { Type } from '@google/genai'
import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildGeminiDraftResponseSchema, geminiDraftSchemaNarrationHints } from '../src/modules/llm/llm-gemini-draft-schema'

describe('buildGeminiDraftResponseSchema', () => {
  it('sets scenes minItems/maxItems from draft plan bounds', () => {
    const schema = buildGeminiDraftResponseSchema(6, 7)
    expect(schema.type).toBe(Type.OBJECT)
    const scenes = schema.properties?.scenes as { minItems?: string; maxItems?: string }
    expect(scenes.minItems).toBe('6')
    expect(scenes.maxItems).toBe('7')
  })

  it('requires top-level draft keys (sharedVisualContext optional, khớp Zod)', () => {
    const schema = buildGeminiDraftResponseSchema(3, 5)
    expect(schema.required).toEqual(
      expect.arrayContaining(['title', 'hook', 'cta', 'caption', 'hashtags', 'scenes']),
    )
    expect(schema.required).not.toContain('sharedVisualContext')
  })

  it('embeds DraftPlan narration caps in scene narration description when draftPlan passed', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const schema = buildGeminiDraftResponseSchema(6, 7, { draftPlan: plan, targetSceneCount: plan.targetSceneCount })
    const caps = geminiDraftSchemaNarrationHints(schema)
    expect(caps.totalMaxChars).toBe(plan.maxNarrationChars)
    expect(caps.scene1MaxChars).toBeGreaterThan(20)
    const hook = schema.properties?.hook as { description?: string }
    expect(hook.description).toMatch(/≤\d+ chars/)
    expect(caps.narrationMaxLength).toBeGreaterThan(30)
  })
})