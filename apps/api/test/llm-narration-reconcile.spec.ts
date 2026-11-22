import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

function narrLen(n: number) {
  const seed = 'Trôi chì khi dòng xiết '
  let s = seed
  while (s.length < n) s += 'á'
  return s.slice(0, n)
}

describe('narration duration (5.8.17 — content-driven)', () => {
  it('51 chars scene 1 @ 4s declared → duration derived ~5s without redistributing other scenes', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    raw.hook = 'Trôi chì khi dòng mạnh?'
    const narr51 = narrLen(51)
    raw.scenes[0]!.narration = narr51
    raw.scenes[0]!.durationSeconds = 4
    const draft = parseScriptDraft(raw, { plan, durationMode: 'manual' })
    expect(draft.scenes[0]!.narration).toBe(narr51)
    expect(draft.scenes[0]!.durationSeconds).toBeGreaterThanOrEqual(5)
  })

  it('7 scenes 51 chars scene 1 still rejected by 30s/scene hard cap only if speech > 30s', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    raw.hook = 'Trôi chì khi dòng mạnh?'
    raw.scenes[0]!.narration = narrLen(51)
    raw.scenes[0]!.durationSeconds = 4
    const draft = parseScriptDraft(raw, plan)
    expect(draft.scenes[0]!.durationSeconds).toBeLessThanOrEqual(30)
  })

  it('Fake draft still parses @ 30s', () => {
    parseScriptDraft(buildFakeDraft({ topic: 'ao', targetDurationSec: 30 }), resolveDraftPlan({ targetDurationSec: 30 }))
  })
})