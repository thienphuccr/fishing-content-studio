import { describe, expect, it } from 'vitest'
import { resolveDraftPlan, CONTENT_PILLARS } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'

function structuredVisual(action: string) {
  return `Subject: người câu. Action: ${action}. Location: ven biển. Time/lighting: chiều. Camera: cận. Equipment: cần. Avoid: hoạt hình.`
}

const EN =
  'Photorealistic vertical 9:16 documentary photograph. Vietnamese sea fishing scene. Realistic water. No text or logos on image.'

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
        visualDescription: structuredVisual('quan sát chì trôi'),
        imagePromptEn: `${EN} Checking sinker drift.`,
        screenText: 'Trôi chì?',
        durationSeconds: 3,
      },
      {
        narration: 'Chì tròn thường cản nước khi dòng đổi.',
        visualDescription: structuredVisual('cầm chì tròn'),
        imagePromptEn: `${EN} Round sinker in hand.`,
        screenText: 'Chì tròn',
        durationSeconds: 4,
      },
      {
        narration: 'Dây to dễ bow — thử chì dẹt.',
        visualDescription: structuredVisual('so sánh chì dẹt'),
        imagePromptEn: `${EN} Flat sinker comparison.`,
        screenText: 'Giảm lực cản',
        durationSeconds: 4,
      },
      {
        narration: 'Quan sát điểm thả vài phút.',
        visualDescription: structuredVisual('nhìn điểm thả'),
        imagePromptEn: `${EN} Watching cast point.`,
        screenText: 'Quan sát',
        durationSeconds: 4,
      },
      {
        narration: 'Chỉnh theo phiên, không công thức chung.',
        visualDescription: structuredVisual('chỉnh độ nặng chì'),
        imagePromptEn: `${EN} Adjusting weight.`,
        screenText: 'Theo dõi',
        durationSeconds: 4,
      },
      {
        narration: 'Đánh dấu vị trí cọc trên bờ bằng đá nhỏ.',
        visualDescription: structuredVisual('ghi chú sổ tay'),
        imagePromptEn: `${EN} Writing notes in notebook.`,
        screenText: 'Ghi chú',
        durationSeconds: 4,
      },
      {
        narration: 'Chụp ảnh setup trên điện thoại để so sánh lần sau.',
        visualDescription: structuredVisual('đánh dấu điểm thả'),
        imagePromptEn: `${EN} Marking fishing spot.`,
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

  it('extends scene duration for long narration (Gemini-like)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const long =
      'Nhiều anh em đi câu đáy biển hay thắc mắc, sao rõ ràng dùng chì nặng rồi mà mồi vẫn cứ bị dòng nước cuốn trôi đi?'
    const draft = baseDraft({
      scenes: baseDraft().scenes.map((s, i) =>
        i === 1
          ? { ...s, narration: long, durationSeconds: 4 }
          : s,
      ),
    })
    const parsed = parseScriptDraft(draft, plan)
    expect(parsed.scenes[1]!.narration).toBe(long)
    expect(parsed.scenes[1]!.durationSeconds).toBeGreaterThan(4)
  })

  it('normalizes hook metadata over HOOK_MAX_CHARS during parse', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const hook = (`Trôi chì khi dòng mạnh? ${'chi tiết '.repeat(12)}`).slice(0, 55)
    expect(hook.length).toBeGreaterThan(48)
    const draft = baseDraft({
      hook,
      scenes: baseDraft().scenes.map((s, i) =>
        i === 0 ? { ...s, narration: hook.slice(0, 40), durationSeconds: 5 } : s,
      ),
    })
    const parsed = parseScriptDraft(draft, plan)
    expect(parsed.hook.length).toBeLessThanOrEqual(48)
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
    expect(() => parseScriptDraft(baseDraft({ scenes }), plan)).toThrow(/khẳng định|vượt ngân sách/)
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

  it('normalizes hook metadata over 48 chars during reconcile', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const hook = `Trôi chì khi dòng mạnh? ${'X'.repeat(30)}`
    expect(hook.length).toBeGreaterThan(48)
    const draft = baseDraft({
      hook,
      scenes: baseDraft().scenes.map((s, i) =>
        i === 0 ? { ...s, durationSeconds: 5, narration: 'Trôi chì khi dòng mạnh? Quan sát thêm.' } : s,
      ),
    })
    const parsed = parseScriptDraft(draft, plan)
    expect(parsed.hook.length).toBeLessThanOrEqual(48)
  })
})