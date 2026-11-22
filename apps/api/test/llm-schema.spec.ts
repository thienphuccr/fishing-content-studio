import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

describe('script draft Zod schema', () => {
  it('accepts ~3–4 scenes for 15s target', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 15 })
    const draft = parseScriptDraft(
      buildFakeDraft({ topic: 'câu nhanh', targetDurationSec: 15, maxScenes: 4 }),
      plan,
    )
    expect(draft.scenes.length).toBeGreaterThanOrEqual(3)
    expect(draft.scenes.length).toBeLessThanOrEqual(4)
  })

  it('accepts a valid Fake draft with structured visuals (~7 scenes @ 30s)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const draft = parseScriptDraft(buildFakeDraft({ topic: 'câu mực đêm', targetDurationSec: 30 }), plan)
    expect(draft.scenes.length).toBeGreaterThanOrEqual(6)
    expect(draft.scenes.length).toBeLessThanOrEqual(7)
    expect(draft.hashtags.length).toBeGreaterThanOrEqual(3)
    expect(draft.hashtags.length).toBeLessThanOrEqual(5)
    expect(draft.scenes.reduce((sum, scene) => sum + (scene.durationSeconds ?? 0), 0)).toBeGreaterThan(0)
    expect(draft.scenes[0].visualDescription).toMatch(/Subject:/)
    expect(draft.scenes[0].imagePromptEn.length).toBeGreaterThanOrEqual(80)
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
          caption: 'Caption mô tả nội dung hợp lệ.',
          hashtags: ['#cauca', '#fishingvietnam', '#tiktok'],
          scenes: [
            {
              narration: 'Cảnh một mô tả đủ ba từ trở lên.',
              visualDescription:
                'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
              screenText: '',
            },
            {
              narration: 'Cảnh hai khác hoàn toàn cảnh một.',
              visualDescription:
                'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
              screenText: '',
            },
          ],
        },
        plan,
      ),
    ).toThrow(/Số cảnh|>=3/)
  })

  it('rejects filler narration patterns', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(() =>
      parseScriptDraft(
        {
          title: 'Filler',
          hook: 'Hook mở bài thực tế.',
          cta: 'CTA',
          caption: 'Caption mô tả nội dung hợp lệ.',
          hashtags: ['#cauca', '#fishingvietnam', '#tiktok'],
          scenes: Array.from({ length: 7 }, (_, i) => ({
            narration:
              i === 2
                ? 'Giữ nhịp thở đều để làm gì đó không rõ.'
                : i === 0
                  ? 'Hook mở bài thực tế về mồi đêm ven bờ.'
                  : `Bước ${i + 1}: quan sát mồi và nhịp thả câu đêm.`,
            visualDescription:
              'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.',
            screenText: '',
            durationSeconds: 4,
          })),
        },
        plan,
      ),
    ).toThrow(/filler/)
  })

  it('accepts total narration above old 310 char budget when durations expand', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'dài', targetDurationSec: 30 })
    raw.hook = buildFakeDraft({ topic: 'dài', targetDurationSec: 30 }).hook
    const total = raw.scenes.reduce((a, s) => a + s.narration.length, 0)
    expect(total).toBeLessThan(400)
    const draft = parseScriptDraft(raw, plan)
    expect(draft.scenes.length).toBeGreaterThanOrEqual(6)
  })
})