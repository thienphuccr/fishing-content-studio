import { describe, expect, it } from 'vitest'
import { resolveDraftPlan, CONTENT_PILLARS } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'

const structuredVisual =
  'Subject: người câu. Action: quan sát mồi. Location: ven biển. Time/lighting: chiều. Camera: cận. Equipment: cần. Avoid: hoạt hình.'

function baseDraft(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Thử chủ đề',
    hook: 'Trôi chì khi dòng mạnh?',
    cta: 'Thử giảm lực cản dây — theo dõi thêm video về câu đáy.',
    caption: 'Góc nhìn câu đáy khi nước chảy.',
    hashtags: ['#cauca', '#caudaybien', '#meocauca'],
    sharedVisualContext: {
      setting: 'Bờ biển Việt Nam',
      timeLighting: 'Ban ngày',
      mainSubject: 'Cần thủ',
      equipment: 'Cần máy',
      imageStyle: 'Cinematic 3D',
      consistencyNotes: 'Đồng nhất tông màu',
    },
    scenes: [
      {
        narration: 'Trôi chì khi dòng mạnh?',
        visualDescription: structuredVisual,
        screenText: 'Trôi chì?',
        durationSeconds: 3,
      },
      {
        narration: 'Chì tròn thường cản nước khi dòng đổi.',
        visualDescription: structuredVisual,
        screenText: 'Chì tròn',
        durationSeconds: 4,
      },
      {
        narration: 'Dây to dễ bow — thử chì dẹt.',
        visualDescription: structuredVisual,
        screenText: 'Giảm lực cản',
        durationSeconds: 4,
      },
      {
        narration: 'Quan sát điểm thả vài phút.',
        visualDescription: structuredVisual,
        screenText: 'Quan sát',
        durationSeconds: 4,
      },
      {
        narration: 'Chỉnh theo phiên, không công thức chung.',
        visualDescription: structuredVisual,
        screenText: 'Theo dõi',
        durationSeconds: 4,
      },
      {
        narration: 'Ghi setup để so sánh lần sau.',
        visualDescription: structuredVisual,
        screenText: 'Ghi chú',
        durationSeconds: 4,
      },
      {
        narration: 'Lưu điểm thả, chỉnh nhẹ phiên sau.',
        visualDescription: structuredVisual,
        screenText: 'Lưu ý',
        durationSeconds: 4,
      },
    ],
    ...overrides,
  }
}

describe('narration duration validation (5.8.8)', () => {
  for (const duration of [15, 30, 45, 60] as const) {
    it(`Fake draft passes duration checks @ ${duration}s`, () => {
      const plan = resolveDraftPlan({ targetDurationSec: duration })
      const draft = parseScriptDraft(
        buildFakeDraft({ topic: 'kiểm tra ao', targetDurationSec: duration }),
        plan,
      )
      expect(draft.scenes.length).toBeGreaterThanOrEqual(plan.sceneMin)
    })
  }

  for (const pillar of CONTENT_PILLARS) {
    it(`Fake passes for pillar ${pillar}`, () => {
      const plan = resolveDraftPlan({ targetDurationSec: 30, pillar })
      const draft = parseScriptDraft(
        buildFakeDraft({ topic: 'chủ đề thử', targetDurationSec: 30, pillar }),
        plan,
      )
      expect(draft.scenes.length).toBeGreaterThanOrEqual(6)
    })
  }

  it('rejects narration too long for durationSeconds (Gemini-like)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const long =
      'Nhiều anh em đi câu đáy biển hay thắc mắc, sao rõ ràng dùng chì nặng rồi mà mồi vẫn cứ bị dòng nước cuốn trôi đi?'
    const draft = baseDraft({
      scenes: [
        {
          narration: long,
          visualDescription: structuredVisual,
          durationSeconds: 4,
        },
        ...baseDraft().scenes.slice(1),
      ],
    })
    expect(() => parseScriptDraft(draft, plan)).toThrow(/vượt ngân sách|vượt.*ký tự/)
  })

  it('rejects hook that is too long', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const hook = `Trôi chì khi dòng xiết ${'chi tiết '.repeat(10)}`.slice(0, 90)
    const draft = baseDraft({
      hook,
      scenes: baseDraft().scenes.map((s, i) =>
        i === 0 ? { ...s, narration: hook.slice(0, 50), durationSeconds: 4 } : s,
      ),
    })
    expect(() => parseScriptDraft(draft, plan)).toThrow(/Hook.*tối đa/)
  })

  it('rejects awkward engagement CTA', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const draft = baseDraft({ cta: 'Anh em thấy cách này thế nào, comment nhé?' })
    expect(() => parseScriptDraft(draft, plan)).toThrow(/CTA gượng|vượt.*ký tự|vượt ngân sách/)
  })

  it('rejects overassertive specialist phrasing', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const scenes = baseDraft().scenes.map((s, i) =>
      i === 1
        ? {
            ...s,
            narration: 'Nguyên nhân chính là do chì tròn.',
          }
        : s,
    )
    expect(() => parseScriptDraft(baseDraft({ scenes }), plan)).toThrow(/khẳng định quá mức|vượt ngân sách/)
  })

  it('accepts compact valid narrations (no false positive)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(() => parseScriptDraft(baseDraft(), plan)).not.toThrow()
  })

  it('allows natural CTA without engagement-bait patterns', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(() =>
      parseScriptDraft(
        baseDraft({
          cta: 'Lần tới thử giảm cỡ dây rồi so điểm thả.',
        }),
        plan,
      ),
    ).not.toThrow()
  })

  it('rejects hook longer than scene-1 narration budget', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const hook = `Trôi chì khi dòng mạnh? ${'X'.repeat(30)}`
    const draft = baseDraft({
      hook,
      scenes: baseDraft().scenes.map((s, i) =>
        i === 0 ? { ...s, durationSeconds: 3, narration: hook.slice(0, 40) } : s,
      ),
    })
    expect(() => parseScriptDraft(draft, plan)).toThrow(/Hook.*tối đa/)
  })
})