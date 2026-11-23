import {
  maxNarrationCharsForSpeakingPlan,
  resolveDraftPlan,
  speakingBudgetSeconds,
} from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import {
  allocateSceneNarrationBudgets,
  draftNarrationBudgetBlock,
  geminiNarrationSchemaHints,
  resolveDraftNarrationBudget,
} from '../src/modules/llm/llm-draft-narration-guidance'
import {
  buildGeminiDraftResponseSchema,
  geminiDraftSchemaNarrationHints,
} from '../src/modules/llm/llm-draft-structural-contract'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'
import { resolveDraftSceneConstraints } from '../src/modules/llm/llm-draft-plan'

describe('Wave 3 — draft narration budget guidance', () => {
  const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISH_DISCOVERY', maxScenes: 7 })
  const sceneCount = plan.targetSceneCount

  it('DraftPlan maxNarrationChars matches speaking budget formula', () => {
    const expected = maxNarrationCharsForSpeakingPlan(30, sceneCount)
    expect(plan.maxNarrationChars).toBe(expected)
    expect(expected).toBeLessThan(340)
    expect(expected).toBeGreaterThan(280)
    const summary = resolveDraftNarrationBudget(plan, sceneCount)
    expect(summary.totalMaxChars).toBe(plan.maxNarrationChars)
    expect(summary.speakingSeconds).toBe(speakingBudgetSeconds(30, sceneCount))
  })

  it('scene budgets favor short opener and room for middle scenes', () => {
    const budgets = allocateSceneNarrationBudgets(plan, sceneCount)
    expect(budgets).toHaveLength(sceneCount)
    expect(budgets[0]!.role).toBe('hook_beat')
    expect(budgets[0]!.targetMaxChars).toBeLessThan(budgets[2]!.targetMaxChars)
    expect(budgets.at(-1)!.role).toBe('close')
    const sumTargets = budgets.reduce((a, b) => a + b.targetMaxChars, 0)
    expect(sumTargets).toBeLessThanOrEqual(plan.maxNarrationChars + 20)
  })

  it('prompt, DraftPlan and Gemini schema agree on total narration cap', () => {
    const constraints = resolveDraftSceneConstraints(plan, 'manual')
    const block = draftNarrationBudgetBlock(plan, constraints.targetSceneCount)
    expect(block).toContain(`≤${plan.maxNarrationChars} ký tự`)
    expect(block).toMatch(/Cảnh 1/)

    const prompt = buildScriptDraftPrompt({
      topic: 'Vì sao cá hề sống được giữa xúc tu hải quỳ?',
      pillar: 'FISH_DISCOVERY',
      targetDurationSec: 30,
      durationMode: 'manual',
    })
    expect(prompt).toContain(`≤${plan.maxNarrationChars} ký tự`)
    expect(prompt).toMatch(/Kế hoạch nội dung|ƯU TIÊN THỜI LƯỢNG/)

    const schema = buildGeminiDraftResponseSchema(constraints.minScenes, constraints.maxScenes, {
      draftPlan: plan,
      targetSceneCount: plan.targetSceneCount,
    })
    const hints = geminiNarrationSchemaHints(plan, plan.targetSceneCount)
    const fromSchema = geminiDraftSchemaNarrationHints(schema)
    expect(fromSchema.totalMaxChars).toBe(hints.totalMaxChars)
    expect(fromSchema.totalMaxChars).toBe(plan.maxNarrationChars)
    expect(fromSchema.scene1MaxChars).toBe(hints.scene1MaxChars)
  })
})