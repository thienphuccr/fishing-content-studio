import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { normalizeGeminiDraftRawBeforeSchema } from '../src/modules/llm/llm-draft-gemini-preparse'
import { llmDraftSchema, parseScriptDraft } from '../src/modules/llm/llm-schema'

// re-export helper for unit tests (private fn tested via duplicate inline)
function normalizeOne(value: unknown): unknown {
  const scenes = [{ durationSeconds: value }]
  const out = normalizeGeminiDraftRawBeforeSchema({ title: 't', scenes }) as {
    scenes: { durationSeconds?: unknown }[]
  }
  return out.scenes[0]!.durationSeconds
}

describe('normalizeGeminiDraftRawBeforeSchema', () => {
  it('keeps positive integers', () => {
    expect(normalizeOne(6)).toBe(6)
  })

  it('rounds finite positive decimals', () => {
    expect(normalizeOne(4.2)).toBe(4)
    expect(normalizeOne(4.7)).toBe(5)
    expect(normalizeOne(5.5)).toBe(6)
  })

  it('does not coerce null, NaN, Infinity, strings, or negatives', () => {
    expect(normalizeOne(null)).toBeNull()
    expect(normalizeOne(Number.NaN)).toBeNaN()
    expect(normalizeOne(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY)
    expect(normalizeOne('4.5')).toBe('4.5')
    expect(normalizeOne(-2)).toBe(-2)
    expect(normalizeOne(0)).toBe(0)
  })

  it('leaves missing durationSeconds on scene', () => {
    const raw = { scenes: [{ narration: 'x' }] }
    const out = normalizeGeminiDraftRawBeforeSchema(raw) as { scenes: Record<string, unknown>[] }
    expect(out.scenes[0]).not.toHaveProperty('durationSeconds')
  })
})

describe('parseScriptDraft + decimal durationSeconds', () => {
  const plan = resolveDraftPlan({ targetDurationSec: 30 })

  it('schema accepts decimal duration after pre-round normalize', () => {
    const raw = buildFakeDraft({ topic: 'phao', targetDurationSec: 30 })
    raw.scenes[1]!.durationSeconds = 5.4
    const parsed = llmDraftSchema.parse(normalizeGeminiDraftRawBeforeSchema(raw))
    expect(parsed.scenes[1]!.durationSeconds).toBe(5)
  })

  it('parseScriptDraft no longer fails Zod on decimal durationSeconds', () => {
    const raw = buildFakeDraft({ topic: 'phao', targetDurationSec: 30 })
    raw.scenes[1]!.durationSeconds = 4.6
    const draft = parseScriptDraft(raw, plan)
    expect(draft.scenes.every((s) => s.durationSeconds == null || Number.isInteger(s.durationSeconds))).toBe(true)
  })

  it('rejects null durationSeconds', () => {
    const raw = buildFakeDraft({ topic: 'phao', targetDurationSec: 30 })
    raw.scenes[0]!.durationSeconds = null as unknown as number
    expect(() => parseScriptDraft(raw, plan)).toThrow(/durationSeconds|schema|Invalid/)
  })

  it('rejects string durationSeconds', () => {
    const raw = buildFakeDraft({ topic: 'phao', targetDurationSec: 30 })
    raw.scenes[0]!.durationSeconds = '5' as unknown as number
    expect(() => parseScriptDraft(raw, plan)).toThrow()
  })

  it('rejects out-of-range after round (31.2 -> 31)', () => {
    const raw = buildFakeDraft({ topic: 'phao', targetDurationSec: 30 })
    raw.scenes[0]!.durationSeconds = 31.2
    expect(() => parseScriptDraft(raw, plan)).toThrow(/30|durationSeconds|schema/)
  })
})