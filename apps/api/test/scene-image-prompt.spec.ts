import { describe, expect, it } from 'vitest'
import {
  CLOUDFLARE_PROMPT_MAX,
  DEMO_DONG_BUN_SCENES,
  buildCloudflarePromptFromVisual,
  buildCloudflarePromptLegacy55D,
  buildSceneImagePrompt,
  previewCloudflarePromptsForScript,
  structureCloudflareScene,
} from '../src/modules/image-generation/scene-image-prompt'

const SCRIPT_TITLE = 'Câu đêm: Câu đồng bùn'

describe('Cloudflare structured prompts (5.5E.1)', () => {
  it('preview builds four English prompts under max length', () => {
    const previews = previewCloudflarePromptsForScript(SCRIPT_TITLE, DEMO_DONG_BUN_SCENES)
    expect(previews).toHaveLength(4)
    for (const row of previews) {
      expect(row.structured.length).toBeLessThanOrEqual(CLOUDFLARE_PROMPT_MAX)
      expect(row.structured).toMatch(/Subject:/)
      expect(row.structured).toMatch(/Action:/)
      expect(row.structured).toMatch(/Avoid:/)
      expect(row.structured).toContain(row.visualDescription)
    }
  })

  it('muddy-pond script keeps consistent shared context across scenes', () => {
    const previews = previewCloudflarePromptsForScript(SCRIPT_TITLE, DEMO_DONG_BUN_SCENES)
    const sharedSnippets = [
      'rural Vietnam',
      'Nighttime',
      'flashlight',
      'Spinning fishing rod',
      'No wooden boats',
    ]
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
    expect(previews[3].structured).toMatch(/wind nylon line back onto the spool/i)
    expect(previews[3].structured).toMatch(/bucket/i)
    expect(previews[3].structured).toMatch(/No fish visible/i)
  })

  it('structured prompt differs from legacy and is fully English guidance', () => {
    const visual = DEMO_DONG_BUN_SCENES[0].visualDescription
    const legacy = buildCloudflarePromptLegacy55D(visual)
    const structured = buildCloudflarePromptFromVisual(visual, {
      scriptTitle: SCRIPT_TITLE,
      sceneOrder: 1,
    })
    expect(legacy.startsWith(visual)).toBe(true)
    expect(structured.startsWith('Vietnamese scene note')).toBe(true)
    expect(structured).toMatch(/Subject:/)
    expect(structured.length).toBeGreaterThan(legacy.length)
  })

  it('sea morning scene does not force muddy-pond bible', () => {
    const visual = 'Ngư dân ven biển buổi sáng, sóng nhẹ, máy câu cầm tay.'
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 1 })
    expect(prompt).not.toMatch(/Muddy pond and field edge/)
    expect(prompt).toContain(visual)
  })

  it('structureCloudflareScene maps close-up hands scene', () => {
    const s = structureCloudflareScene(DEMO_DONG_BUN_SCENES[1].visualDescription, 2, null)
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
    expect(prompt).toMatch(/No readable text/i)
    expect(prompt).toMatch(/not a collage/i)
  })

  it('uses structured sceneVisual fields directly in English prompt', () => {
    const visual =
      'Subject: Góc bóng râm dưới lán câu · Action: cá hoạt động gần bờ · Location: hồ câu Việt Nam · Time/lighting: nắng nhẹ · Camera: over-under split view · Equipment: cần máy · Avoid: storyboard'
    const prompt = buildCloudflarePromptFromVisual(visual, { sceneOrder: 2 })
    expect(prompt).toMatch(/over-under split view/i)
    expect(prompt).toMatch(/Góc bóng râm/i)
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