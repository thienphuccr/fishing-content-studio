import { describe, expect, it } from 'vitest'
import type { ScriptScene } from '@/types/api'
import {
  CHATGPT_IMAGE_GENERATION_INSTRUCTION,
  formatScriptForChatGptCopy,
} from './chatgpt-script-copy'

function scene(overrides: Partial<ScriptScene> & { sceneOrder: number }): ScriptScene {
  return {
    id: `scene-${overrides.sceneOrder}`,
    scriptId: 'script-1',
    sceneOrder: overrides.sceneOrder,
    duration: overrides.duration ?? 4,
    narration: overrides.narration ?? `Lời thoại cảnh ${overrides.sceneOrder}`,
    visualDescription: overrides.visualDescription ?? '',
    imagePromptEn: overrides.imagePromptEn ?? '',
    screenText: overrides.screenText ?? '',
    transition: 'none',
    footageAssetId: null,
    generatedImageAssetId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('formatScriptForChatGptCopy', () => {
  it('starts with ChatGPT image instruction', () => {
    const text = formatScriptForChatGptCopy({
      title: 'Test',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [scene({ sceneOrder: 1, narration: 'X' })],
    })
    expect(text.startsWith(CHATGPT_IMAGE_GENERATION_INSTRUCTION)).toBe(true)
  })

  it('includes full fields without truncation', () => {
    const longNarration = 'Đêm nay thử nhịp chậm, ' + 'ăn cá '.repeat(80)
    const longVisual = 'Subject: ' + 'mô tả '.repeat(40)
    const longEn = 'Photorealistic ' + 'fishing '.repeat(50)
    const text = formatScriptForChatGptCopy({
      title: 'Cần cứng hơn có thực sự dễ kéo cá lớn?',
      hook: 'Cứng không phải lúc nào cũng lợi.',
      caption: 'Caption ngắn',
      hashtags: ['#cauca', '#fishingvietnam'],
      scenes: [
        scene({
          sceneOrder: 1,
          narration: longNarration,
          visualDescription: longVisual,
          imagePromptEn: longEn,
          screenText: 'Tiêu đề cảnh 1',
        }),
      ],
    })
    expect(text).toContain(longNarration.trim())
    expect(text).toContain(longVisual.trim())
    expect(text).toContain(longEn.trim())
    expect(text).toContain('Tiêu đề cảnh 1')
    expect(text).toContain('scene_01.png')
    expect(text).toContain('cover.png')
  })

  it('orders scenes by sceneOrder and numbers files', () => {
    const text = formatScriptForChatGptCopy({
      title: 'T',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [
        scene({ sceneOrder: 3, narration: 'Ba' }),
        scene({ sceneOrder: 1, narration: 'Một' }),
        scene({ sceneOrder: 2, narration: 'Hai' }),
      ],
    })
    const i1 = text.indexOf('Cảnh 01')
    const i2 = text.indexOf('Cảnh 02')
    const i3 = text.indexOf('Cảnh 03')
    expect(i1).toBeLessThan(i2)
    expect(i2).toBeLessThan(i3)
    expect(text.slice(i1, i2)).toContain('Một')
    expect(text.slice(i2, i3)).toContain('Hai')
    expect(text.slice(i3)).toContain('Ba')
    expect(text).toContain('scene_03.png')
  })

  it('omits optional empty blocks', () => {
    const text = formatScriptForChatGptCopy({
      title: 'Chỉ tiêu đề',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [scene({ sceneOrder: 1, screenText: '', imagePromptEn: '', visualDescription: '' })],
    })
    expect(text).not.toContain('Hook:')
    expect(text).not.toContain('Caption:')
    expect(text).not.toContain('Tiêu đề trên ảnh')
    expect(text).not.toContain('imagePromptEn:')
  })

  it('preserves Vietnamese diacritics', () => {
    const text = formatScriptForChatGptCopy({
      title: 'Giữa trưa, cá tìm vùng nước mát',
      hook: 'Trưa nắng — đừng vội đổi mồi.',
      caption: '',
      hashtags: [],
      scenes: [scene({ sceneOrder: 1, narration: 'Ở ao kín, cá thường lì khi nước ấm.' })],
    })
    expect(text).toContain('Giữa trưa, cá tìm vùng nước mát')
    expect(text).toContain('Ở ao kín')
  })
})