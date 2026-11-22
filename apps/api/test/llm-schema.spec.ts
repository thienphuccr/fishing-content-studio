import { describe, expect, it } from 'vitest'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

describe('script draft Zod schema', () => {
  it('accepts a valid Fake draft with structured visuals (4–8 scenes)', () => {
    const draft = parseScriptDraft(buildFakeDraft('câu mực đêm'))
    expect(draft.scenes.length).toBeGreaterThanOrEqual(4)
    expect(draft.scenes.length).toBeLessThanOrEqual(8)
    const total = draft.scenes.reduce((sum, scene) => sum + scene.narration.length, 0)
    expect(total).toBeLessThanOrEqual(1200)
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
    expect(() =>
      parseScriptDraft({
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
      }),
    ).toThrow(/4/)
  })

  it('rejects total narration over max characters', () => {
    const long = (n: number) =>
      `Lời thoại dài cố ý cảnh ${n}. ${'x'.repeat(200)}`.slice(0, 220)
    expect(() =>
      parseScriptDraft({
        title: 'Quá dài',
        hook: 'Hook',
        cta: 'CTA',
        caption: 'Caption',
        hashtags: ['#cauca'],
        scenes: [1, 2, 3, 4, 5, 6].map((n) => ({
          narration: long(n),
          visualDescription:
            'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
          screenText: '',
        })),
      }),
    ).toThrow(/1200/)
  })
})
