import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import type { LlmDraft } from '../src/modules/llm/llm.types'
import {
  normalizeHashtagDisplay,
  normalizeHashtagKey,
  validateDraftSeriesGuard,
  validateDraftTikTokMetadata,
} from '../src/modules/llm/llm-tiktok-metadata'

function baseDraft(overrides: Partial<LlmDraft> = {}): LlmDraft {
  return {
    title: 'Câu đêm ven hồ',
    hook: 'Đèn pin soi mồi — đừng bật thẳng mặt nước.',
    cta: 'Bình luận chỗ bạn thường câu.',
    caption:
      '🎣 Đêm câu, bạn soi mồi kiểu nào?\n\nNhiều người bỏ qua tầng nước khác nhau khi soi đèn. Bạn hay dùng mẹo gì ở hồ?',
    hashtags: ['#cauca', '#fishingvietnam', '#demu', '#fishinglab'],
    sharedVisualContext: 'Rod, night lake.',
    scenes: [{ narration: 'Soi mồi đêm cần quan sát tầng nước.', screenText: 'Soi mồi', visualDescription: 'x', imagePromptEn: 'x', durationSeconds: 5 }],
    ...overrides,
  }
}

describe('TikTok metadata validators (5.8.10)', () => {
  it('normalizes Vietnamese hashtags and dedupes', () => {
    const draft = baseDraft({ hashtags: ['#CâuCá', 'cauca', '#DEMu'] })
    validateDraftTikTokMetadata(draft)
    expect(draft.hashtags).toEqual(['#câucá', '#cauca', '#demu'])
    expect(normalizeHashtagKey('#CaDem')).toBe('cadem')
    expect(() => validateDraftTikTokMetadata(baseDraft({ hashtags: ['ca dem', '#cauca', '#fish'] }))).toThrow(
      /khoảng trắng/,
    )
  })

  it('rejects caption copying title or hook', () => {
    const title =
      'Câu đêm ven hồ — điểm soi mồi ban đêm nhiều người hay bỏ qua khi chọn vị trí câu dọc bờ hồ tự nhiên'
    const d1 = baseDraft({ title, caption: title })
    expect(() => validateDraftTikTokMetadata(d1)).toThrow(/title/)
    const hook =
      'Đêm pin soi mồi — đừng bật thẳng mặt nước; quan sát tầng nước trước khi đổi điểm câu ban đêm ven hồ'
    const d2 = baseDraft({ hook, caption: hook })
    expect(() => validateDraftTikTokMetadata(d2)).toThrow(/hook/)
  })

  it('rejects banned and duplicate hashtags', () => {
    expect(() =>
      validateDraftTikTokMetadata(baseDraft({ hashtags: ['#fyp', '#cauca', '#dem', '#fishinglab'] })),
    ).toThrow(/spam/)
    expect(() =>
      validateDraftTikTokMetadata(baseDraft({ hashtags: ['#cauca', '#cauca', '#demu', '#fishinglab'] })),
    ).toThrow(/trùng/)
  })

  it('rejects series phrasing on title/hook', () => {
    expect(() => validateDraftSeriesGuard(baseDraft({ title: 'Mẹo câu phần 2' }))).toThrow(/series/)
    expect(() => validateDraftSeriesGuard(baseDraft({ hook: 'Tiếp tục series hôm qua' }))).toThrow(/series/)
  })

  it('parseScriptDraft keeps normalized hashtags on persist path', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu mực đêm ven bờ', targetDurationSec: 30 })
    raw.hashtags = ['CauMuc', '#cauca', '#caudem']
    const draft = parseScriptDraft(raw, plan)
    expect(draft.hashtags.every((h) => h.startsWith('#'))).toBe(true)
    expect(new Set(draft.hashtags.map(normalizeHashtagKey)).size).toBe(draft.hashtags.length)
  })
})