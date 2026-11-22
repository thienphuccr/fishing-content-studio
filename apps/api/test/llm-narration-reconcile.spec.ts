import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { tryReconcileSceneDurations } from '../src/modules/llm/llm-narration-reconcile'

const structuredVisual =
  'Subject: người câu. Action: quan sát mồi. Location: ven biển. Time/lighting: chiều. Camera: cận. Equipment: cần. Avoid: hoạt hình.'

function narrLen(n: number) {
  const seed = 'Trôi chì khi dòng xiết '
  let s = seed
  while (s.length < n) s += 'á'
  return s.slice(0, n)
}

function sixSceneDraft(overrides: {
  scene1Narration: string
  scene1Duration?: number
  scene2Duration?: number
  scene6Duration?: number
  restDuration?: number
}) {
  const d = overrides.restDuration ?? 4
  const make = (narration: string, durationSeconds: number) => ({
    narration,
    visualDescription: structuredVisual,
    screenText: '',
    durationSeconds,
  })
  const scene1 = make(overrides.scene1Narration, overrides.scene1Duration ?? 4)
  const scenes = [
    scene1,
    make('Góc hai: chì tròn gặp dòng đổi hướng nhẹ.', overrides.scene2Duration ?? d),
    make('Góc ba: dây to dễ bow — thử giảm lực cản.', d),
    make('Góc bốn: quan sát điểm thả thêm vài phút.', d),
    make('Góc năm: chỉnh nhẹ theo từng phiên nước.', d),
    make('Góc sáu: ghi setup để so sánh lần sau.', overrides.scene6Duration ?? 5),
  ]
  return {
    title: 'Kiểm tra reconcile',
    hook: 'Trôi chì khi dòng mạnh?',
    cta: 'Thử trên sông nhỏ trước khi ra biển lớn.',
    caption: 'Caption giữ nguyên sau reconcile — kiểm tra TikTok.',
    hashtags: ['#cauca', '#meocau', '#cautay'],
    scenes,
  }
}

describe('narration duration reconciliation (5.8.14)', () => {
  it('51 chars / 4s scene 1 + donor scenes → bumps scene 1 to 5s (6 scenes @ 30s)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const narr51 = narrLen(51)
    expect(narr51.length).toBe(51)
    const raw = sixSceneDraft({ scene1Narration: narr51, scene1Duration: 4, scene2Duration: 4 })
    const sumBefore = raw.scenes.reduce((a, s) => a + s.durationSeconds, 0)
    const capBefore = raw.caption
    expect(tryReconcileSceneDurations(raw, plan)).toBe(true)
    const draft = parseScriptDraft(raw, plan)
    expect(draft.scenes[0]!.durationSeconds).toBe(5)
    expect(draft.scenes.some((s, i) => i > 0 && s.durationSeconds === 4)).toBe(true)
    const sumAfter = draft.scenes.reduce((a, s) => a + (s.durationSeconds ?? 0), 0)
    expect(sumAfter).toBe(sumBefore)
    expect(draft.caption).toBe(capBefore)
    expect(draft.scenes[0]!.narration).toBe(narr51)
  })

  it('51 chars / 4s without slack donors → cannot reconcile (7 scenes shareCap 44)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const narr51 = narrLen(51)
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    raw.hook = 'Trôi chì khi dòng mạnh?'
    raw.scenes[0]!.narration = narr51
    raw.scenes[0]!.durationSeconds = 4
    for (let i = 1; i < raw.scenes.length; i++) {
      raw.scenes[i]!.narration = `Bước ${i + 1}: góc nhìn riêng cho tình huống câu.`
      raw.scenes[i]!.durationSeconds = 4
    }
    expect(tryReconcileSceneDurations(raw, plan)).toBe(false)
    expect(() => parseScriptDraft(raw, plan)).toThrow(/Cảnh 1|vượt ngân sách/)
  })

  it('fails when total narration exceeds plan budget — no text trim', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 15 })
    const raw = buildFakeDraft({ topic: 'tối giản', targetDurationSec: 15 })
    const long = 'A'.repeat(200)
    for (const s of raw.scenes) s.narration = long
    expect(tryReconcileSceneDurations(raw, plan)).toBe(false)
  })

  it('preserves durations when already valid (Fake @ 30s)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'ao', targetDurationSec: 30 })
    const before = raw.scenes.map((s) => s.durationSeconds)
    const cap = raw.caption
    expect(tryReconcileSceneDurations(raw, plan)).toBe(true)
    expect(raw.scenes.map((s) => s.durationSeconds)).toEqual(before)
    const draft = parseScriptDraft(raw, plan)
    expect(draft.caption).toBe(cap)
  })

  for (const target of [15, 30, 45, 60] as const) {
    it(`Fake draft still parses @ ${target}s after reconcile path`, () => {
      const plan = resolveDraftPlan({ targetDurationSec: target })
      parseScriptDraft(buildFakeDraft({ topic: 'kiểm tra', targetDurationSec: target }), plan)
    })
  }
})