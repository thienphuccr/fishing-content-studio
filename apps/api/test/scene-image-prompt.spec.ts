import { describe, expect, it } from 'vitest'
import {
  CLOUDFLARE_PROMPT_MAX,
  DEMO_DONG_BUN_SCENES,
  buildCloudflarePromptFromVisual,
  buildCloudflarePromptLegacy55D,
  buildSceneImagePrompt,
  buildSceneImagePromptForGemini,
  parseStructuredVisualFields,
  previewCloudflarePromptsForScript,
  resolveScriptSharedContext,
  shouldAppendNarrationToCloudflarePrompt,
  structureCloudflareScene,
  visualMentionsNight,
} from '../src/modules/image-generation/scene-image-prompt'

const SCRIPT_TITLE = 'Câu đêm: Câu đồng bùn'

describe('Cloudflare structured prompts (5.5E.1 + Flux 1/2)', () => {
  it('preview builds four English prompts under max length', () => {
    const previews = previewCloudflarePromptsForScript(SCRIPT_TITLE, DEMO_DONG_BUN_SCENES)
    expect(previews).toHaveLength(4)
    for (const row of previews) {
      expect(row.structured.length).toBeLessThanOrEqual(CLOUDFLARE_PROMPT_MAX)
      expect(row.structured).toMatch(/Subject:/)
      expect(row.structured).toMatch(/Action:/)
      expect(row.structured).toMatch(/Avoid:/)
    }
  })

  it('muddy-pond script keeps consistent shared context across scenes', () => {
    const previews = previewCloudflarePromptsForScript(SCRIPT_TITLE, DEMO_DONG_BUN_SCENES)
    const sharedSnippets = ['rural Vietnam', 'Nighttime', 'flashlight', 'Spinning fishing rod', 'No wooden boats']
    for (const row of previews) {
      for (const snippet of sharedSnippets) {
        expect(row.structured).toMatch(new RegExp(snippet, 'i'))
      }
    }
  })

  it('scene actions and camera differ per scene order', () => {
    const previews = previewCloudflarePromptsForScript(SCRIPT_TITLE, DEMO_DONG_BUN_SCENES)
    expect(previews[0].structured).toMatch(/flashlight beam/i)
    expect(previews[0].structured).toMatch(/Medium shot/i)
    expect(previews[1].structured).toMatch(/Close-up/i)
    expect(previews[1].structured).toMatch(/hands and spinning reel/i)
    expect(previews[2].structured).toMatch(/Rod slightly bent/i)
    expect(previews[2].structured).toMatch(/9:16/i)
    expect(previews[3].structured).toMatch(/Winding nylon line back onto the reel spool/i)
    expect(previews[3].structured).toMatch(/bucket/i)
    expect(previews[3].structured).toMatch(/No fish visible/i)
  })

  it('structured prompt differs from legacy and does not duplicate full scene note', () => {
    const visual =
      'Subject: Góc bóng râm · Action: cá hoạt động gần bờ · Location: hồ câu Việt Nam · Time/lighting: nắng nhẹ · Camera: medium · Equipment: cần máy · Avoid: storyboard'
    const legacy = buildCloudflarePromptLegacy55D(visual)
    const structured = buildCloudflarePromptFromVisual(visual, { sceneOrder: 2 })
    expect(legacy.startsWith(visual)).toBe(true)
    expect(structured.startsWith('Vietnamese scene note')).toBe(false)
    expect(structured).toMatch(/Subject:/)
    expect((structured.match(/Subject:/g) || []).length).toBe(1)
    expect(structured).not.toContain('Vietnamese scene note (authority)')
  })

  it('sea morning scene does not force muddy-pond bible', () => {
    const visual = 'Ngư dân ven biển buổi sáng, sóng nhẹ, máy câu cầm tay.'
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 1 })
    expect(prompt).not.toMatch(/Muddy pond and field edge/)
    expect(prompt).toContain(visual)
  })

  it('scene 1 midday structured visual is not forced to night', () => {
    const visual = `Subject: Cá tìm vùng nước mát
Action: bơi gần bờ hồ
Location: hồ dịch vụ có lán câu
Time/lighting: giữa trưa nắng gắt
Camera: medium shot
Equipment: cần máy
Avoid: chữ trên ảnh`
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 1, scriptTitle: 'Giữa trưa câu hồ' })
    expect(visualMentionsNight(visual)).toBe(false)
    expect(prompt).toMatch(/giữa trưa|Bright midday|nắng/i)
    expect(prompt).not.toMatch(/flashlight beam/i)
    expect(prompt).not.toMatch(/Nighttime, dark sky, primary light from a handheld flashlight/)
  })

  it('true night scene still gets night lighting', () => {
    const visual = DEMO_DONG_BUN_SCENES[0].visualDescription
    const prompt = buildCloudflarePromptFromVisual(visual, { scriptTitle: SCRIPT_TITLE, sceneOrder: 1 })
    expect(visualMentionsNight(visual)).toBe(true)
    expect(prompt).toMatch(/flashlight|Nighttime|đèn pin/i)
  })

  it('parser supports middle dot and newlines', () => {
    const dotted =
      'Subject: Quạt nước · Action: tạo dòng · Location: hồ dịch vụ · Time/lighting: trưa · Camera: wide · Equipment: quạt · Avoid: chữ'
  const multiline = `Subject: Tay cầm cần
Action: quăng mồi
Location: bờ sông
Time/lighting: chiều mát
Camera: close-up
Equipment: cần lure
Avoid: logo`
    expect(parseStructuredVisualFields(dotted)?.subject).toBe('Quạt nước')
    expect(parseStructuredVisualFields(multiline)?.location).toBe('bờ sông')
  })

  it('narration skipped when structured visual is complete', () => {
    const visual =
      'Subject: A · Action: B · Location: C · Time/lighting: trưa nắng · Camera: medium · Equipment: rod · Avoid: text'
    expect(shouldAppendNarrationToCloudflarePrompt(visual, 'Nội dung narration không liên quan địa điểm')).toBe(false)
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 1 }, 'Nội dung narration')
    expect(prompt).not.toMatch(/Narration context/)
  })

  it('structureCloudflareScene maps close-up hands scene', () => {
    const shared = resolveScriptSharedContext(SCRIPT_TITLE)
    const s = structureCloudflareScene(DEMO_DONG_BUN_SCENES[1].visualDescription, 2, shared)
    expect(s.subject).toMatch(/hands/i)
    expect(s.action).toMatch(/line and reel/i)
    expect(s.camera).toMatch(/Close-up/i)
  })

  it('buildSceneImagePrompt cloudflare passes script context via optional arg', () => {
    const prompt = buildSceneImagePrompt(
      {
        visualDescription: DEMO_DONG_BUN_SCENES[2].visualDescription,
        narration: 'x',
        screenText: '',
        sceneOrder: 3,
      },
      'cloudflare',
      { scriptTitle: SCRIPT_TITLE },
    )
    expect(prompt).toMatch(/Rod slightly bent/i)
    expect(prompt).toMatch(/rural Vietnam/i)
  })

  it('detects service-pond shared context for sunny pond scripts', () => {
    const visual =
      'Subject: Quạt nước · Action: tạo dòng chảy · Location: hồ dịch vụ ven chòi câu · Time/lighting: trưa nắng · Camera: medium shot · Equipment: aerator · Avoid: chữ trên ảnh'
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 4, scriptTitle: 'Câu hồ dịch vụ nắng gắt' })
    expect(prompt).toMatch(/hồ dịch vụ|fishing pond/i)
    expect(prompt).toMatch(/not collage/i)
  })

  it('uses structured sceneVisual fields directly in English prompt', () => {
    const visual =
      'Subject: Góc bóng râm dưới lán câu · Action: cá hoạt động gần bờ · Location: hồ câu Việt Nam · Time/lighting: nắng nhẹ · Camera: over-under split view · Equipment: cần máy · Avoid: storyboard'
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 2 })
    expect(prompt).toMatch(/over-under split view/i)
    expect(prompt).toMatch(/Góc bóng râm/i)
  })

  it('prefers stored imagePromptEn for Cloudflare', () => {
    const en =
      'Photorealistic vertical 9:16. Vietnamese angler at pond midday with float and umbrella. Eye-level shot. No text.'
    const prompt = buildSceneImagePrompt(
      {
        imagePromptEn: en,
        visualDescription: 'Subject: ignored when en present',
        narration: 'Không đưa vào prompt',
        screenText: '',
        sceneOrder: 2,
      },
      'cloudflare',
    )
    expect(prompt).toContain(en)
    expect(prompt).not.toContain('Không đưa vào prompt')
  })

  it('buildSceneImagePromptForGemini appends character lock from VISUAL_BIBLE', () => {
    const intro = `VISUAL_BIBLE (giữ nhất quán giữa các cảnh):
Chủ thể: Cần thủ nữ Việt Nam 22–28 tuổi, Sport Fishing
Nhất quán: Cùng khuôn mặt và trang phục`
    const scene = {
      visualDescription: 'Subject: Cần thủ nữ · Location: bờ hồ',
      imagePromptEn:
        'Photorealistic documentary photography. Vietnamese woman angler mid-20s in sport fishing outfit at freshwater lake bank, late morning light, vertical 9:16, sharp detail, no text, no watermark, no collage.',
      narration: 'x',
      screenText: '',
      sceneOrder: 1,
    }
    const prompt = buildSceneImagePromptForGemini(scene, {
      introduction: intro,
      allScenes: [scene],
    })
    expect(prompt).toMatch(/woman|female/i)
    expect(prompt).toMatch(/Character consistency lock/i)
    expect(prompt).toMatch(/do not depict a man/i)
  })

  it('buildSceneImagePromptForGemini skips lock suffix on no-human scene', () => {
    const intro = `VISUAL_BIBLE (giữ nhất quán):
Chủ thể: Cần thủ nữ 22–28 Sport Fishing
Nhất quán: cùng khuôn mặt`
    const scene = {
      visualDescription: 'Subject: Địa hình đáy · Location: Dưới nước · Equipment: Không có người',
      imagePromptEn:
        'Photorealistic documentary underwater photography. Freshwater lake bottom contour and ledges, gentle surface light rays, vertical 9:16, clear water, no anglers, no people, no text, no watermark, no collage.',
      narration: 'x',
      screenText: '',
      sceneOrder: 2,
    }
    const prompt = buildSceneImagePromptForGemini(scene, { introduction: intro, allScenes: [scene] })
    expect(prompt).not.toMatch(/Character consistency lock/)
  })

  it('keeps fake provider using combined scene fields', () => {
    const prompt = buildSceneImagePrompt(
      {
        visualDescription: 'Hồ đá',
        narration: 'Lời test',
        screenText: '',
        sceneOrder: 1,
      },
      'fake',
    )
    expect(prompt).toContain('Hồ đá')
    expect(prompt).toContain('Lời test')
    expect(prompt).not.toMatch(/Subject:/)
  })
})