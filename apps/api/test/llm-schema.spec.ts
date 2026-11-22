import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

describe('script draft Zod schema', () => {
  it('accepts ~4–6 scenes for 20s target (legacy-style short scripts)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 20 })
    const draft = parseScriptDraft(
      buildFakeDraft({ topic: 'câu nhanh', targetDurationSec: 20, maxScenes: 6 }),
      plan,
    )
    expect(draft.scenes.length).toBeGreaterThanOrEqual(4)
    expect(draft.scenes.length).toBeLessThanOrEqual(6)
  })

  it('accepts a valid Fake draft with structured visuals (~8 scenes @ 30s)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const draft = parseScriptDraft(buildFakeDraft({ topic: 'câu mực đêm', targetDurationSec: 30 }), plan)
    expect(draft.scenes.length).toBeGreaterThanOrEqual(6)
    expect(draft.scenes.length).toBeLessThanOrEqual(8)
    const total = draft.scenes.reduce((sum, scene) => sum + scene.narration.length, 0)
    expect(total).toBeLessThanOrEqual(plan.maxNarrationChars)
    expect(draft.scenes[0].visualDescription).toMatch(/Subject:/)
    expect(draft.title).toBeTruthy()
    expect(draft.hook).toBeTruthy()
    expect(draft.cta).toBeTruthy()
  })

  it('rejects non-object JSON payloads', () => {
    expect(() => parseScriptDraft('not-json')).toThrow()
    expect(() => parseScriptDraft(null)).toThrow()
  })

  it('rejects missing required fields', () => {
    expect(() => parseScriptDraft({ title: 'Thiếu hook', scenes: [] })).toThrow()
  })

  it('rejects the wrong scene count', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(() =>
      parseScriptDraft(
        {
          title: 'Hai cảnh',
          hook: 'Hook',
          cta: 'CTA',
          caption: 'Caption',
          hashtags: ['#cauca'],
          scenes: [
            {
              narration: 'Một.',
              visualDescription:
                'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
              screenText: '',
            },
            {
              narration: 'Hai.',
              visualDescription:
                'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
              screenText: '',
            },
          ],
        },
        plan,
      ),
    ).toThrow(/Số cảnh|>=4/)
  })

  it('rejects total narration over max characters', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const long = (n: number) =>
      `Lời thoại dài cố ý cảnh ${n}. ${'x'.repeat(200)}`.slice(0, 220)
    expect(() =>
      parseScriptDraft(
        {
          title: 'Quá dài',
          hook: 'Hook',
          cta: 'CTA',
          caption: 'Caption',
          hashtags: ['#cauca'],
          scenes: Array.from({ length: 8 }, (_, i) => ({
            narration: long(i + 1),
            visualDescription:
              'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
            screenText: '',
            durationSeconds: 4,
          })),
        },
        plan,
      ),
    ).toThrow(/Tổng lời thoại/)
  })
})