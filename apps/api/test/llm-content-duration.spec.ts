import { describe, expect, it } from 'vitest'
import {
  estimateDraftTimelineSeconds,
  estimateSceneDurationSecondsFromNarration,
  estimateSpeechSecondsFromChars,
} from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { applyContentDrivenSceneDurations } from '../src/modules/llm/llm-content-duration'
import { buildSceneEffectiveDurationSec } from '../src/modules/video-jobs/script-scene-timing'
import { resolveDraftPlan } from '@fcs/shared'

function narrLen(n: number) {
  const seed = 'Trôi chì khi dòng xiết '
  let s = seed
  while (s.length < n) s += 'á'
  return s.slice(0, n)
}

describe('content-driven duration (5.8.17)', () => {
  it('scene 2: 52 chars @ Gemini 4s → duration ~5s, narration intact', () => {
    const narr52 = narrLen(52)
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    raw.hook = 'Trôi chì khi dòng mạnh?'
    raw.scenes[0]!.narration = 'Trôi chì khi dòng mạnh? Quan sát phao trước khi chỉnh.'
    raw.scenes[1]!.narration = narr52
    raw.scenes[1]!.durationSeconds = 4
    const before = narr52
    const draft = parseScriptDraft(raw, { plan, durationMode: 'manual' })
    expect(draft.scenes[1]!.narration).toBe(before)
    expect(draft.scenes[1]!.durationSeconds).toBeGreaterThanOrEqual(5)
    expect(draft.scenes[1]!.durationSeconds).toBeLessThanOrEqual(30)
  })

  it('328 chars total @ 30s manual passes without trimming narration', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu', targetDurationSec: 30 })
    raw.hook = 'Trôi chì khi dòng mạnh?'
    const per = 46
    const stems = [
      'Trôi chì khi dòng mạnh? Quan sát phao trước khi chỉnh.',
      'Chì tròn gặp dòng đổi — giảm lực cản dây ngắn.',
      'Dây bow nhẹ khi nước xiết — thử tốc độ quay.',
      'Điểm thả sâu hơn một mét khi gió tạt bờ.',
      'Kiểm tra máy trơn, siết khóa trước phao.',
      'Ghi chú setup để so sánh phiên sau.',
    ]
    for (let i = 0; i < 6; i++) {
      raw.scenes[i]!.narration = `${stems[i]}${' thêm'.repeat(Math.max(0, Math.ceil((per - stems[i]!.length) / 5)))}`.slice(0, per)
    }
    raw.scenes[6]!.narration = 'Thu dây chậm, tránh vướng đá khi kết phiên đêm.' + ' x'.repeat(10)
    const sum0 = raw.scenes.reduce((a, s) => a + s.narration.length, 0)
    expect(sum0).toBeGreaterThan(310)
    const narrs = raw.scenes.map((s) => s.narration)
    const draft = parseScriptDraft(raw, { plan, durationMode: 'manual' })
    expect(draft.scenes.map((s) => s.narration)).toEqual(narrs.map((n) => n.trim()))
  })

  it('short vs long scenes get different durationSeconds', () => {
    const short = 'Mở đầu ngắn.'
    const long = 'Trôi chì khi dòng xiết quan sát thêm vài giây thực tế cho cảnh dài hơn.'
    expect(estimateSceneDurationSecondsFromNarration(short)).toBeLessThan(
      estimateSceneDurationSecondsFromNarration(long),
    )
  })

  it('auto mode allows scene count unlike strict 30s planner bounds', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'tối giản', targetDurationSec: 15, maxScenes: 4 })
    parseScriptDraft(raw, { plan, durationMode: 'auto' })
  })

  it('TTS longer than base duration extends scene (no trim)', () => {
    expect(buildSceneEffectiveDurationSec(4, 5200)).toBeGreaterThanOrEqual(5.2)
  })

  it('TTS shorter than base follows audio (no script padding)', () => {
    expect(buildSceneEffectiveDurationSec(9, 4660)).toBeLessThan(6)
  })

  it('rejects scene narration needing more than 30s speech', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'x', targetDurationSec: 30 })
    raw.hook = 'Trôi chì khi dòng mạnh?'
    raw.scenes[0]!.narration = ('Trôi chì khi dòng xiết quan sát thêm vài giây '.repeat(16)).slice(0, 340)
    expect(() => parseScriptDraft(raw, plan)).toThrow(/vượt tối đa 30s\/cảnh/)
  })

  it('applyContentDrivenSceneDurations is idempotent', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'ao', targetDurationSec: 30 })
    parseScriptDraft(raw, plan)
    const durs = raw.scenes.map((s) => s.durationSeconds)
    applyContentDrivenSceneDurations(raw)
    expect(raw.scenes.map((s) => s.durationSeconds)).toEqual(durs)
  })

  it('regression: fake draft + manual plan', () => {
    parseScriptDraft(buildFakeDraft({ topic: 'câu mực', targetDurationSec: 30 }), resolveDraftPlan({ targetDurationSec: 30 }))
  })

  it('speech estimate aligns with shared helper', () => {
    const t = 'Trôi chì khi dòng mạnh?'
    expect(estimateSpeechSecondsFromChars(t.length)).toBeCloseTo(t.length / 11, 5)
  })

  it('timeline includes inter-scene pause', () => {
    const draft = buildFakeDraft({ topic: 'x', targetDurationSec: 30 })
    applyContentDrivenSceneDurations(draft)
    expect(estimateDraftTimelineSeconds(draft.scenes)).toBeGreaterThan(
      draft.scenes.reduce((a, s) => a + (s.durationSeconds ?? 0), 0),
    )
  })

  it('sceneVisual missing location still passes with shared context (5.8.15)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'vis', targetDurationSec: 30 })
    parseScriptDraft(raw, { plan, durationMode: 'auto' })
  })
})