import { describe, expect, it } from 'vitest'
import { maxNarrationCharsForSpeakingPlan, resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import {
  NARRATION_TOTAL_SOFT_TRIM_OVERAGE_MAX,
  narrationBudgetForDraft,
  trySoftTrimDraftNarrationToBudget,
} from '../src/modules/llm/llm-narration-trim'

function padNarration(base: string, targetLen: number) {
  let s = base.trim()
  while (s.length < targetLen) s += ' thêm'
  return s.slice(0, targetLen)
}

describe('narration soft trim (5.8.16)', () => {
  it('narrationBudgetForDraft uses actual scene count not targetSceneCount only', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(narrationBudgetForDraft(plan, 6)).toBe(maxNarrationCharsForSpeakingPlan(30, 6))
    expect(narrationBudgetForDraft(plan, 7)).toBe(maxNarrationCharsForSpeakingPlan(30, 7))
    expect(narrationBudgetForDraft(plan, 6)).toBeGreaterThan(narrationBudgetForDraft(plan, 7))
  })

  it('trims 328/310 for 30s/7 scenes and parseScriptDraft passes', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    const budget = narrationBudgetForDraft(plan, raw.scenes.length)
    expect(budget).toBe(310)
    raw.hook = 'Trôi chì khi dòng mạnh?'
    const stems = [
      'Trôi chì khi dòng mạnh? Quan sát phao trước khi chỉnh.',
      'Chì tròn gặp dòng đổi — giảm lực cản dây ngắn.',
      'Dây bow nhẹ khi nước xiết — thử tốc độ quay.',
      'Điểm thả sâu hơn một mét khi gió tạt bờ.',
      'Kiểm tra máy trơn, siết khóa trước phao.',
      'Ghi chú setup để so sánh phiên sau.',
    ]
    const per = 46
    for (let i = 0; i < raw.scenes.length - 1; i++) {
      raw.scenes[i]!.narration = padNarration(stems[i]!, per)
    }
    const baseLast = 'Thu dây chậm, tránh vướng đá khi kết phiên.'
    const last = raw.scenes.length - 1
    raw.scenes[last]!.narration = padNarration(baseLast, 328 - per * last)

    let sum = raw.scenes.reduce((a, s) => a + s.narration.length, 0)
    expect(sum).toBe(328)

    expect(trySoftTrimDraftNarrationToBudget(raw, plan)).toBe(true)
    sum = raw.scenes.reduce((a, s) => a + s.narration.length, 0)
    expect(sum).toBeLessThanOrEqual(budget)

    const draft = parseScriptDraft(raw, plan)
    expect(draft.scenes.reduce((a, s) => a + s.narration.length, 0)).toBeLessThanOrEqual(budget)
  })

  it('rejects overage beyond soft trim threshold', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    const budget = narrationBudgetForDraft(plan, raw.scenes.length)
    const sum0 = raw.scenes.reduce((a, s) => a + s.narration.length, 0)
    let need = budget - sum0 + NARRATION_TOTAL_SOFT_TRIM_OVERAGE_MAX + 5
    for (let i = 0; i < raw.scenes.length && need > 0; i++) {
      const s = raw.scenes[i]!
      const add = Math.min(12, need)
      s.narration = padNarration(s.narration, s.narration.length + add)
      need -= add
    }
    expect(trySoftTrimDraftNarrationToBudget(raw, plan)).toBe(false)
    expect(() => parseScriptDraft(raw, plan)).toThrow(/vượt ngân sách|vượt quá mức|Tổng lời thoại/)
  })

  it('Fake draft unchanged when already within budget', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'ao', targetDurationSec: 30 })
    const before = raw.scenes.map((s) => s.narration)
    expect(trySoftTrimDraftNarrationToBudget(raw, plan)).toBe(true)
    expect(raw.scenes.map((s) => s.narration)).toEqual(before)
    parseScriptDraft(raw, plan)
  })
})