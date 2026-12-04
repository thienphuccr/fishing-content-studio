import { describe, expect, it } from 'vitest'
import type { ScriptScene } from '@/types/api'
import {
  CHATGPT_IMAGE_GENERATION_INSTRUCTION,
  buildScriptConsistencyBrief,
  formatScriptForChatGptCopy,
  scriptSceneLooksOnShore,
  scriptSceneLooksScientificIllustration,
  scriptSceneLooksUnderwater,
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
  it('includes ChatGPT image instruction and draft banner when unlocked', () => {
    const text = formatScriptForChatGptCopy({
      title: 'Test',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [scene({ sceneOrder: 1, narration: 'X' })],
    })
    expect(text).toContain('BẢN NHÁP — CHƯA KHÓA SẢN XUẤT')
    expect(text).toContain(CHATGPT_IMAGE_GENERATION_INSTRUCTION)
    expect(text).toContain('=== ĐỒNG NHẤT TỪ DỮ LIỆU KỊCH BẢN')
    expect(text).toContain('logo-fish-and-tree')
  })

  it('builds consistency brief from scene visuals', () => {
    const brief = buildScriptConsistencyBrief([
      scene({
        sceneOrder: 1,
        visualDescription:
          'Subject: Cần thủ A · Location: Bờ hồ nước ngọt VN · Time/lighting: Sáng muộn · Equipment: Cần phao đỏ',
      }),
      scene({
        sceneOrder: 2,
        visualDescription:
          'Subject: Đáy hồ · Location: Dưới nước cùng hồ VN · Time/lighting: Sáng muộn',
        imagePromptEn: 'Photorealistic documentary underwater photography',
      }),
    ])
    expect(brief).toContain('Số ảnh cảnh cần tạo: 2')
    expect(brief).toContain('Bờ hồ nước ngọt VN')
    expect(brief).toContain('cùng một hệ môi trường')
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
    const i1 = text.indexOf('KHỐI CẢNH 01')
    const i2 = text.indexOf('KHỐI CẢNH 02')
    const i3 = text.indexOf('KHỐI CẢNH 03')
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
    expect(text).toContain('KHÔNG in lên ảnh')
    expect(text).not.toContain('imagePromptEn:')
  })

  it('includes VISUAL_BIBLE female lock and warns on male imagePromptEn conflict', () => {
    const introduction = `VISUAL_BIBLE (giữ nhất quán giữa các cảnh):
Chủ thể: Cần thủ nữ Việt Nam 22–28 tuổi, Sport Fishing
Nhất quán: Cùng khuôn mặt, tóc, trang phục`
    const text = formatScriptForChatGptCopy({
      title: 'Chọn phao phù hợp',
      hook: '',
      caption: '',
      hashtags: [],
      introduction,
      scenes: [
        scene({
          sceneOrder: 1,
          imagePromptEn: 'young man angler with float at lake shore',
        }),
      ],
    })
    expect(text).toContain('VISUAL_BIBLE')
    expect(text).toContain('CHARACTER LOCK')
    expect(text).toContain('CẢNH BÁO')
    expect(text).not.toContain('~40% nam trẻ')
  })

  it('locks A/B characters for ep8-style script without youth replacement', () => {
    const text = formatScriptForChatGptCopy({
      title: 'Bí quyết chọn điểm',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [
        scene({
          sceneOrder: 1,
          visualDescription:
            'Subject: Cần thủ A và B · Equipment: A: áo navy, nón rêu, phao đỏ; B: áo olive, nón xám, phao xanh',
          imagePromptEn: 'angler A navy shirt olive-green cap red float',
        }),
      ],
    })
    expect(text).toContain('CHARACTER LOCK')
    expect(text).not.toMatch(/thay.*22–30/)
    expect(text).not.toContain('Sport Fishing')
    expect(text).toContain('Không áp gợi ý luân phiên')
  })

  it('emits five scene files without extra scenes', () => {
    const text = formatScriptForChatGptCopy({
      title: 'T',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [1, 2, 3, 4, 5].map((n) => scene({ sceneOrder: n })),
    })
    expect(text).toContain('Số ảnh cảnh cần tạo: 5')
    expect(text).toContain('scene_05.png')
    expect(text).not.toContain('scene_06.png')
  })

  it('emits six scene files', () => {
    const text = formatScriptForChatGptCopy({
      title: 'T',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [1, 2, 3, 4, 5, 6].map((n) => scene({ sceneOrder: n })),
    })
    expect(text).toContain('Số ảnh cảnh cần tạo: 6')
    expect(text).toContain('scene_06.png')
  })

  it('warns no angler on underwater-only scene', () => {
    const text = formatScriptForChatGptCopy({
      title: 'T',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [
        scene({
          sceneOrder: 2,
          visualDescription:
            'Subject: Địa hình đáy · Location: Dưới nước cùng hồ · Equipment: Không có người',
          imagePromptEn: 'underwater freshwater lake bottom contour',
        }),
      ],
    })
    expect(text).toContain('KHÔNG thêm cần thủ')
    expect(text).toContain('Fish & Tree')
  })

  it('does not infer shore from lake or daylight keywords alone', () => {
    const pond = scene({
      sceneOrder: 4,
      visualDescription:
        'Subject: Vật trong nước · Location: Hồ nước ngọt trong · Action: gợn mặt nước nhẹ',
      imagePromptEn: 'freshwater lake surface ripples, natural daylight',
    })
    expect(scriptSceneLooksOnShore(pond)).toBe(false)
    expect(scriptSceneLooksUnderwater(pond)).toBe(false)
  })

  it('offshore boat with underwater uses boat as primary environment', () => {
    const intro = `---ENVIRONMENT_PLAN_V2---\n${JSON.stringify({
      primaryEnvironment: 'Biển / tàu câu ngoài khơi',
    })}\n---END_ENVIRONMENT_PLAN_V2---`
    const brief = buildScriptConsistencyBrief(
      [
        scene({
          sceneOrder: 1,
          visualDescription: 'Location: trên boong tàu câu',
        }),
        scene({
          sceneOrder: 2,
          visualDescription: 'Location: lớp nước sâu dưới biển',
          imagePromptEn: 'underwater deep sea current on fishing line',
        }),
      ],
      { introduction: intro, primaryEnvironment: 'Biển / tàu câu ngoài khơi' },
    )
    expect(brief).toMatch(/Môi trường chính: Biển \/ tàu câu ngoài khơi/)
    expect(brief).toContain('góc bổ trợ')
    expect(brief).not.toContain('Môi trường chính: dưới nước')
  })

  it('underwater-only brief does not claim shore and underwater mix', () => {
    const brief = buildScriptConsistencyBrief([
      scene({
        sceneOrder: 1,
        visualDescription: 'Location: Nước ngọt · Camera: Ngang dưới nước',
        imagePromptEn: 'underwater macro freshwater fish',
      }),
      scene({
        sceneOrder: 3,
        visualDescription: 'Subject: Cắt lớp hệ đường bên · Location: Minh họa',
        imagePromptEn: 'scientific 3D cross-section lateral line',
      }),
    ])
    expect(brief).not.toContain('cảnh trên bờ và dưới nước')
    expect(brief).toContain('Môi trường chính: dưới nước')
    expect(brief).toContain('minh họa khoa học')
    expect(scriptSceneLooksScientificIllustration({ visualDescription: 'Cắt lớp', imagePromptEn: 'cross-section', narration: '' })).toBe(true)
  })

  it('shore plus underwater still warns to keep same water body', () => {
    const brief = buildScriptConsistencyBrief([
      scene({
        sceneOrder: 1,
        visualDescription: 'Location: Bờ hồ nước ngọt VN',
      }),
      scene({
        sceneOrder: 2,
        visualDescription: 'Location: Dưới nước cùng hồ',
        imagePromptEn: 'underwater photography',
      }),
    ])
    expect(brief).toContain('cảnh trên bờ và dưới nước')
  })

  it('cover block requires title centered on cover.png', () => {
    const text = formatScriptForChatGptCopy({
      title: 'T',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [scene({ sceneOrder: 1 })],
    })
    expect(text).toContain('KHỐI COVER | cover.png')
    expect(text).toContain('TẠO ẢNH TỪNG CẢNH')
    expect(text).toContain('Tạo ảnh 1')
    expect(text).toContain('CHỐNG LỆCH')
    expect(text).toContain('không đánh số')
  })

  it('cover title uses current script title from input', () => {
    const title = 'Cá cảm nhận chuyển động trong nước bằng cách nào?'
    const text = formatScriptForChatGptCopy({
      title,
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [scene({ sceneOrder: 1 })],
    })
    expect(text).toContain(title)
    expect(text).toContain(`Tiêu đề bìa (CHỈ chữ cover, không số cảnh): ${title}`)
  })

  it('clarifies no text in imagePromptEn does not omit contract overlays', () => {
    const text = formatScriptForChatGptCopy({
      title: 'T',
      hook: '',
      caption: '',
      hashtags: [],
      scenes: [
        scene({
          sceneOrder: 1,
          imagePromptEn: 'macro fish, no text, no watermark',
        }),
      ],
    })
    expect(text).toContain('imagePromptEn vs overlay')
    expect(text).toContain('Fish & Tree')
    expect(text).toContain('screenText')
    expect(text).toContain('macro fish')
    const sceneBlock = text.split('=== KHỐI CẢNH 01 | scene_01.png ===')[1]?.split('\n===')[0] ?? ''
    expect(sceneBlock).toContain('macro fish')
    expect(sceneBlock).not.toMatch(/\bno\s+text\b/i)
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