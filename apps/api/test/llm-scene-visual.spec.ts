import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { llmDraftSchema, parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { resolveSceneVisualFields } from '../src/modules/llm/llm-visual'

const shared = {
  setting: 'Bờ sông nhỏ ven đô thị Việt Nam',
  timeLighting: 'Hoàng hôn, ánh vàng nhẹ',
  mainSubject: 'Cần thủ đứng bờ',
  equipment: 'Cần máy, bật cước nhẹ',
  imageStyle: 'Ảnh thực tế 9:16',
  consistencyNotes: 'Cùng điểm câu trong mọi cảnh',
}

function fullSceneVisual(overrides: Record<string, string | undefined> = {}) {
  return {
    subject: 'Người câu quan sát mồi',
    action: 'Điều chỉnh cần và chờ cá',
    location: overrides.location,
    timeLighting: overrides.timeLighting,
    camera: 'Góc trung cảnh 9:16',
    equipment: overrides.equipment,
    avoid: 'Không chữ số liệu trên màn',
    ...overrides,
  }
}

function geminiDraftWithScenes(
  scenes: Array<{
    narration: string
    sceneVisual: ReturnType<typeof fullSceneVisual>
    durationSeconds?: number
  }>,
) {
  return {
    title: 'Kịch bản thử sceneVisual',
    hook: 'Trôi chì khi dòng mạnh?',
    cta: 'Thử trên sông nhỏ trước khi ra biển lớn.',
    caption: 'Caption kiểm tra parse sceneVisual thiếu location.',
    hashtags: ['#cauca', '#meocau', '#cautay'],
    sharedVisualContext: shared,
    scenes: scenes.map((s) => ({
      narration: s.narration,
      screenText: '',
      durationSeconds: s.durationSeconds ?? 4,
      sceneVisual: s.sceneVisual,
    })),
  }
}

describe('sceneVisual.location (5.8.15)', () => {
  it('resolveSceneVisualFields fills location from sharedVisualContext.setting', () => {
    const r = resolveSceneVisualFields(
      {
        subject: 'Người câu',
        action: 'Quan sát phao',
        camera: 'Cận tay',
        avoid: 'Không hoạt hình',
        equipment: 'Cần',
      },
      shared,
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.fields.location).toBe(shared.setting)
      expect(r.fields.timeLighting).toBe(shared.timeLighting)
    }
  })

  it('accepts Gemini scene 4 without location key when shared setting exists', () => {
    const scenes = Array.from({ length: 6 }, (_, i) => ({
      narration:
        i === 0
          ? 'Mở đầu ngắn về mồi đêm ven bờ.'
          : `Bước ${i + 1}: góc nhìn riêng, không lặp cảnh trước.`,
      sceneVisual: fullSceneVisual(
        i === 3 ? { location: undefined } : { location: 'Ven bờ sông nhỏ' },
      ),
    }))
    const raw = geminiDraftWithScenes(scenes)
    raw.scenes.forEach((s, i) => {
      s.durationSeconds = i === 0 ? 5 : 4
    })
    const parsed = llmDraftSchema.safeParse(raw)
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.scenes[3]!.visualDescription).toContain(`Location: ${shared.setting}`)
      expect(parsed.data.scenes[2]!.visualDescription).toContain('Location: Ven bờ sông nhỏ')
    }
  })

  it('rejects missing location when no sharedVisualContext', () => {
    const r = resolveSceneVisualFields(
      {
        subject: 'Người câu',
        action: 'Quan sát phao',
        camera: 'Cận tay',
        avoid: 'Không hoạt hình',
        equipment: 'Cần',
      },
      undefined,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.field).toBe('location')
  })

  it('rejects missing avoid even with shared context', () => {
    const r = resolveSceneVisualFields(
      {
        subject: 'Người câu',
        action: 'Quan sát phao',
        location: 'Ven bờ sông',
        timeLighting: 'Đêm mát',
        camera: 'Cận tay',
        equipment: 'Cần',
      },
      shared,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.field).toBe('avoid')
  })

  it('Fake draft regression unchanged', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    parseScriptDraft(buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 }), plan)
  })
})