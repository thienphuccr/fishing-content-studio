import { describe, expect, it } from 'vitest'
import { validateDraftScriptQualityGuard } from '../src/modules/llm/llm-script-quality-guard'
import type { LlmDraft } from '../src/modules/llm/llm.types'

describe('Offshore quality guard in draft pipeline', () => {
  it('rejects máy ngang with spinning reel in imagePromptEn', () => {
    const bad: LlmDraft = {
      title: 'Câu ngâm biển sâu',
      hook: 'Hook?',
      cta: 'Câu hỏi?',
      caption: 'Cap',
      hashtags: ['#fishinglab'],
      scenes: [
        {
          narration: 'Thu dây từ độ sâu trên tàu.',
          screenText: 'Thu dây',
          visualDescription: 'Equipment: máy câu ngang, cần câu biển',
          imagePromptEn: 'spinning reel on boat rod',
          durationSeconds: 7,
        },
      ],
    }
    expect(() => validateDraftScriptQualityGuard(bad)).toThrow(/conventional|spinning/)
  })

  it('rejects underground current wording on deep sea draft', () => {
    const bad: LlmDraft = {
      title: 'Câu ngâm biển sâu',
      hook: 'Hook?',
      cta: 'Câu hỏi?',
      caption: 'Cap',
      hashtags: ['#fishinglab'],
      scenes: [
        {
          narration: 'Dòng nước ngầm thường đẩy chì trôi ngang khi thả sâu.',
          screenText: 'Dòng nước ngầm',
          visualDescription: 'Location: dưới biển',
          imagePromptEn: 'underwater line',
          durationSeconds: 8,
        },
      ],
    }
    expect(() => validateDraftScriptQualityGuard(bad)).toThrow(/dòng chảy/)
  })
})