import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { resolveDraftSceneConstraints } from '../src/modules/llm/llm-draft-plan'
import {
  draftContentFirstPlanningBlock,
  draftDurationAwareSceneGuidance,
  draftNarrationDurationPriorityBlock,
} from '../src/modules/llm/llm-draft-content-planning'
import { geminiPerSceneNarrationMaxLength } from '../src/modules/llm/llm-draft-narration-guidance'
import {
  buildGeminiDraftResponseSchema,
  geminiDraftSchemaNarrationHints,
} from '../src/modules/llm/llm-draft-structural-contract'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'

describe('Wave 3B — duration-aware content planning', () => {
  const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISH_DISCOVERY', maxScenes: 7 })
  const constraints = resolveDraftSceneConstraints(plan, 'manual')

  it('prompt includes content planning, scene budget, and no scene-over-brevity conflict', () => {
    const prompt = buildScriptDraftPrompt({
      topic: 'Vì sao cá hề sống được giữa xúc tu hải quỳ?',
      pillar: 'FISH_DISCOVERY',
      targetDurationSec: 30,
      durationMode: 'manual',
    })
    expect(prompt).toMatch(/Kế hoạch nội dung/)
    expect(prompt).toMatch(/KHÔNG thêm trường outline/)
    expect(prompt).toContain(`≤${plan.maxNarrationChars} ký tự`)
    expect(prompt).toMatch(/ƯU TIÊN THỜI LƯỢNG/)
    expect(prompt).toMatch(/ưu tiên \*\*6 cảnh\*\*/i)
    expect(prompt).not.toMatch(/ưu tiên cao hơn viết ngắn gọn/i)
    expect(prompt).not.toMatch(/có thể mở rộng ý/i)
  })

  it('FISH_DISCOVERY is not pushed toward fishing gear jargon', () => {
    const prompt = buildScriptDraftPrompt({
      topic: 'test',
      pillar: 'FISH_DISCOVERY',
      targetDurationSec: 30,
    })
    expect(prompt).toMatch(/sinh thái|thủy sinh/i)
    expect(prompt).not.toMatch(/khóa linh hoạt/)
  })

  it('DraftPlan, schema narration caps and maxLength align', () => {
    const schema = buildGeminiDraftResponseSchema(constraints.minScenes, constraints.maxScenes, {
      draftPlan: plan,
      targetSceneCount: plan.targetSceneCount,
    })
    const fromSchema = geminiDraftSchemaNarrationHints(schema)
    expect(fromSchema.totalMaxChars).toBe(plan.maxNarrationChars)
    const expectedMaxLen = geminiPerSceneNarrationMaxLength(plan, plan.targetSceneCount)
    expect(fromSchema.narrationMaxLength).toBe(expectedMaxLen)
    expect(expectedMaxLen * constraints.maxScenes).toBeLessThan(plan.maxNarrationChars + 80)
  })

  it('planning blocks reference per-scene budgets', () => {
    const block = draftContentFirstPlanningBlock(plan, plan.targetSceneCount, constraints)
    expect(block).toMatch(/Beat 1/)
    expect(block).toMatch(/Beat 7 \(kết/)
    expect(draftNarrationDurationPriorityBlock(plan, plan.targetSceneCount)).toMatch(
      /scenes\[\]\.narration/i,
    )
    expect(draftDurationAwareSceneGuidance(plan, constraints)).toMatch(/ngân sách/)
  })
})