import { describe, expect, it } from 'vitest'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

describe('script draft Zod schema', () => {
  it('accepts a valid Fake draft with 3–5 scenes under 800 chars', () => {
    const draft = parseScriptDraft(buildFakeDraft('câu mực đêm'))
    expect(draft.scenes.length).toBeGreaterThanOrEqual(3)
    expect(draft.scenes.length).toBeLessThanOrEqual(5)
    const total = draft.scenes.reduce((sum, scene) => sum + scene.narration.length, 0)
    expect(total).toBeLessThanOrEqual(800)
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
          { narration: 'Một.', visualDescription: 'A', screenText: '' },
          { narration: 'Hai.', visualDescription: 'B', screenText: '' },
        ],
      }),
    ).toThrow(/3–5/)
  })

  it('rejects total narration over 800 characters', () => {
    const long = 'Lời thoại dài cố ý để vượt hạn mức. '.repeat(8).slice(0, 210)
    expect(() =>
      parseScriptDraft({
        title: 'Quá dài',
        hook: 'Hook',
        cta: 'CTA',
        caption: 'Caption',
        hashtags: ['#cauca'],
        scenes: [
          { narration: long, visualDescription: 'A', screenText: '' },
          { narration: long, visualDescription: 'B', screenText: '' },
          { narration: long, visualDescription: 'C', screenText: '' },
          { narration: long, visualDescription: 'D', screenText: '' },
        ],
      }),
    ).toThrow(/800/)
  })
})
