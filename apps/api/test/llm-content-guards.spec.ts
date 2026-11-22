import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import {
  listicleFramingError,
  narrationTechnicalLeakError,
  validateCaptionNotNarrationDump,
  validateDraftNarrationContent,
  validateDraftTitleQuality,
} from '../src/modules/llm/llm-content-guards'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { ideaSuggestionQualityError } from '../src/modules/llm/llm-idea-quality'

describe('llm content guards', () => {
  it('rejects listicle framing in ideas', () => {
    const err = ideaSuggestionQualityError({
      title: '5 sai lầm khi câu đêm',
      hook: 'Sai một cái là mất mồi.',
      contentAngle: 'Liệt kê lỗi setup đèn và nhịp thả',
      targetAudience: 'Người mới câu đêm',
      appealReason: 'Lỗi hay gặp, dễ sửa',
      pillar: 'FISHING',
      suggestedCategory: 'FISHING_TIPS',
    })
    expect(err).toMatch(/danh sách/)
  })

  it('rejects technical labels in narration', () => {
    const leak = narrationTechnicalLeakError('Subject: cần câu · Action: thả mồi', 0)
    expect(leak).toMatch(/chỉ dẫn kỹ thuật/)
  })

  it('rejects title identical to hook', () => {
    expect(() => validateDraftTitleQuality('Cùng một câu mở đầu', 'Cùng một câu mở đầu')).toThrow(/trùng/)
  })

  it('rejects caption that copies narration block', () => {
    const narr = 'Đêm nay mình thử một nhịp chậm ven bờ, xem nước trước khi thả.'
    expect(() =>
      validateCaptionNotNarrationDump(narr, [{ narration: narr }, { narration: 'Tiếp theo kiểm tra mồi.' }]),
    ).toThrow(/sao chép/)
  })

  it('parseScriptDraft rejects leaked sceneVisual in narration', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    raw.scenes[0]!.narration = 'sceneVisual: thả mồi chậm ven bờ.'
    expect(() => parseScriptDraft(raw, plan)).toThrow(/chỉ dẫn kỹ thuật/)
  })

  it('accepts fake draft through full parse pipeline', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm ven ao', targetDurationSec: 30 })
    expect(() => parseScriptDraft(raw, plan)).not.toThrow()
  })

  it('listicleFramingError catches Vietnamese numerals', () => {
    expect(listicleFramingError('Ba mẹo câu hồ mùa khô')).toMatch(/danh sách/)
  })

  it('validateDraftNarrationContent allows natural last scene', () => {
    expect(() =>
      validateDraftNarrationContent({
        title: 'Nhịp thả đêm ven ao',
        hook: 'Đêm có sóng nhưng chưa có cắn?',
        cta: 'Thử nhịp chậm hơn một lần tối nay.',
        scenes: [{ narration: 'Đêm nay thử nhịp chậm, xem nước trước.' }],
      }),
    ).not.toThrow()
  })
})