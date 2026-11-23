import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { collageImagePromptError } from '../src/modules/llm/llm-draft-scene-quality'
import {
  hollowNarrationError,
  repeatedOpenerAcrossScenesError,
  weakFinalSceneError,
} from '../src/modules/llm/llm-narration-voice'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'

describe('llm narration voice', () => {
  it('rejects hollow AI-style openers', () => {
    expect(hollowNarrationError('Trong video này mình nói về tiếng lạo máy câu.', 0)).toMatch(/sáo/)
    expect(hollowNarrationError('Nghe tiếng lạo khi quay tay.', 0)).toBeNull()
  })

  it('flags repeated sentence openers when too many scenes', () => {
    const scenes = [
      'Quan sát mặt nước lúc sáng.',
      'Quan sát bọt nổi ven bờ.',
      'Quan sát nhịp thả mồi.',
      'Quan sát dây có cáu không.',
      'Quan sát gió có đổi hướng.',
    ].map((narration) => ({ narration }))
    expect(repeatedOpenerAcrossScenesError(scenes)).toMatch(/mở đầu giống/)
    expect(
      repeatedOpenerAcrossScenesError([
        { narration: 'Sáng nay nước lặng.' },
        { narration: 'Thử thả nhịp chậm.' },
        { narration: 'Chì có trôi không.' },
        { narration: 'Đổi điểm đứng.' },
      ]),
    ).toBeNull()
  })

  it('rejects weak final scene recap', () => {
    const err = weakFinalSceneError([
      { narration: 'Kiểm tra trục trước khi ra bờ.' },
      { narration: 'Tóm lại, quan sát kỹ là đủ.' },
    ])
    expect(err).toMatch(/tóm lại/)
  })

  it('parseScriptDraft rejects collage in imagePromptEn', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const longCollage =
      'Photorealistic vertical 9:16 documentary photograph. Vietnamese sea fishing collage contact sheet with multiple panels. Realistic water and gear. Single file look only. No text or logos.'
    expect(collageImagePromptError(longCollage, 0)).toMatch(/collage/)
    const noCollageOk =
      'Photorealistic vertical 9:16 documentary photograph. Vietnamese angler at lake sunrise, single scene, sharp focus on twisted mono line, no collage.'
    expect(collageImagePromptError(noCollageOk, 0)).toBeNull()
    expect(collageImagePromptError('Photorealistic grid of images showing reel setup steps.', 0)).toMatch(
      /collage/,
    )
    expect(collageImagePromptError('Documentary montage of photos at Vietnamese lake shore.', 0)).toMatch(
      /collage/,
    )
    expect(
      collageImagePromptError(
        'Photorealistic close up, vertical 9:16 format, no text, no watermark, no multi-panel.',
        1,
      ),
    ).toBeNull()
    const raw = buildFakeDraft({ topic: 'câu đáy', targetDurationSec: 30 })
    raw.scenes[2]!.imagePromptEn = longCollage
    expect(() => parseScriptDraft(raw, plan)).toThrow(/collage/)
  })
})