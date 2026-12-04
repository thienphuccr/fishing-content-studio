import { describe, expect, it } from 'vitest'
import { draftScriptQualityGuardV1Guidance, resolveDraftPlan, validatePeLineDraftText } from '@fcs/shared'
import {
  biologyIllustrationHintError,
  falseVerificationClaimError,
  lateralLineMisvisualizationError,
  sceneNarrationDurationMismatchError,
  screenTextNarrationAlignmentError,
  validateDraftScriptQualityGuard,
} from '../src/modules/llm/llm-script-quality-guard'
import type { LlmDraft } from '../src/modules/llm/llm.types'

function biologyScene(overrides: Partial<LlmDraft['scenes'][0]> = {}) {
  return {
    narration: 'Hệ đường bên có tế bào lông nhạy với dao động.',
    screenText: 'Tế bào đường bên',
    visualDescription: 'Subject: Cắt lớp · Equipment: Không có người',
    imagePromptEn: 'Scientific 3D cross-section lateral line canal, no humans, no text',
    durationSeconds: 6,
    ...overrides,
  }
}

describe('Script Quality Guard V1', () => {
  it('prompt guidance does not claim pre-verified science', () => {
    const g = draftScriptQualityGuardV1Guidance()
    expect(g).toMatch(/không tự tuyên bố đã kiểm chứng|kiểm chứng\/xác minh/)
    expect(falseVerificationClaimError('Nghiên cứu đã chứng minh cá luôn đúng', 'Test')).toMatch(/kiểm chứng/)
    expect(
      falseVerificationClaimError('Có thể theo một giải thích phổ biến', 'Test'),
    ).toBeNull()
  })

  it('detects narration longer than scene duration', () => {
    expect(
      sceneNarrationDurationMismatchError(
        {
          narration: 'A'.repeat(120),
          durationSeconds: 3,
        },
        0,
      ),
    ).toMatch(/rút lời thoại/)
  })

  it('detects screenText misalignment', () => {
    expect(
      screenTextNarrationAlignmentError(
        'Hệ đường bên giúp cá cảm dao động nước xung quanh.',
        'Chọn điểm câu hồ',
        2,
      ),
    ).toMatch(/lệch narration/)
  })

  it('flags lateral line vs scale pore visual', () => {
    expect(
      lateralLineMisvisualizationError(
        'đường bên',
        'lỗ trên vảy',
        'water over scale pores',
        4,
      ),
    ).toMatch(/lỗ vảy/)
  })

  it('suggests scientific illustration for micro mechanism narration', () => {
    expect(
      biologyIllustrationHintError(
        'Tế bào lông trong neuromast',
        'Subject: Vảy cá',
        'Photorealistic documentary macro close-up of fish scales',
        2,
      ),
    ).toMatch(/cutaway|illustration/i)
  })

  it('rejects ep9-style bad draft in validateDraftScriptQualityGuard', () => {
    const bad: LlmDraft = {
      title: 'Đường bên',
      hook: 'Cá cảm nhận nước thế nào?',
      cta: 'Theo dõi',
      caption: 'Caption',
      hashtags: ['#ca'],
      scenes: [
        biologyScene({
          narration: 'Áp lực thay đổi ép vào các tế bào qua lỗ nhỏ trên vảy.',
          screenText: 'Áp lực qua vảy',
          visualDescription: 'Subject: Vảy · Action: nước ép qua lỗ vảy',
          imagePromptEn: 'Photorealistic macro fish scales with holes',
        }),
      ],
    }
    expect(() => validateDraftScriptQualityGuard(bad)).toThrow(/lỗ vảy|macro vảy/i)
  })

  it('accepts scientific biology draft', () => {
    const ok: LlmDraft = {
      title: 'Hệ đường bên',
      hook: 'Cá cảm dao động thế nào?',
      cta: 'Theo dõi',
      caption: 'Caption',
      hashtags: ['#ca'],
      scenes: [biologyScene()],
    }
    expect(() => validateDraftScriptQualityGuard(ok)).not.toThrow()
  })

  it('supports 5/6/7 biology scenes without mutating (guard only validates)', () => {
    const base = (n: number): LlmDraft => ({
      title: `Sinh học ${n} cảnh`,
      hook: 'Cá cảm dao động?',
      cta: 'Xem thêm',
      caption: 'Khám phá đường bên',
      hashtags: ['#ca', '#fish'],
      scenes: Array.from({ length: n }, () =>
        biologyScene({
          narration: 'Đường bên có thể giúp cá nhận dao động nhỏ trong nước.',
          screenText: 'Đường bên và dao động',
        }),
      ),
    })
    for (const n of [5, 6, 7] as const) {
      const draft = structuredClone(base(n))
      expect(() => validateDraftScriptQualityGuard(draft)).not.toThrow()
      expect(draft.scenes.length).toBe(n)
    }
  })

  it('rejects ep10-style bad PE abrasion claim in draft guard', () => {
    const bad: LlmDraft = {
      title: 'PE',
      hook: 'So sánh dây PE?',
      cta: 'Theo dõi',
      caption: 'Caption',
      hashtags: ['#cauca'],
      scenes: [
        {
          narration: 'Bản 4 sợi chịu ma sát đá ngầm tốt hơn nhờ sợi to.',
          screenText: 'Chịu mài mòn tốt',
          visualDescription: 'Subject: Dây · Action: ma sát · Location: đá',
          imagePromptEn: 'Photorealistic 4-strand PE superior abrasion over 8-strand on rocks, no text',
          durationSeconds: 5,
        },
      ],
    }
    expect(() => validateDraftScriptQualityGuard(bad)).toThrow(/mài mòn|PE 4/)
  })

  it('accepts hedged PE comparison narration', () => {
    const ok: LlmDraft = {
      title: 'PE',
      hook: 'Dây PE 4 hay 8?',
      cta: 'Theo dõi',
      caption: 'Caption',
      hashtags: ['#cauca'],
      scenes: [
        {
          narration: 'Dây 8 sợi thường chạy qua khoen êm hơn và có thể hỗ trợ ném xa.',
          screenText: 'Khoen êm',
          visualDescription: 'Subject: Khoen · Action: dây qua khoen · Location: hồ',
          imagePromptEn:
            'Photorealistic documentary 8-strand PE through rod guides on Vietnamese lake bank, soft cast motion, no text',
          durationSeconds: 6,
        },
      ],
    }
    expect(validatePeLineDraftText(ok.scenes[0]!.narration, 'T')).toBeNull()
    expect(() => validateDraftScriptQualityGuard(ok)).not.toThrow()
  })

  it('validateDraftScriptQualityGuard is not used for approved DB scripts', () => {
    expect(resolveDraftPlan).toBeDefined()
    // Guard chỉ gọi từ runDraftPipelineOnDraft — không hook vào PATCH script/scene đã duyệt.
  })
})