import { describe, expect, it } from 'vitest'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { resolveDraftPlan } from '@fcs/shared'
import {
  buildCloudflarePromptFromImagePromptEn,
  buildGeminiImagePromptFromEn,
  IMAGE_PROMPT_EN_MIN,
} from '../src/modules/llm/llm-image-prompt-en'
import { buildSceneImagePrompt } from '../src/modules/image-generation/scene-image-prompt'

describe('imagePromptEn (Flux 2/2)', () => {
  it('Fake/Gemini draft materializes imagePromptEn per scene', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const draft = parseScriptDraft(buildFakeDraft({ topic: 'câu hồ trưa', targetDurationSec: 30 }), plan)
    expect(draft.scenes.length).toBeGreaterThan(2)
    for (const scene of draft.scenes) {
      expect(scene.imagePromptEn.length).toBeGreaterThanOrEqual(IMAGE_PROMPT_EN_MIN)
      expect(scene.imagePromptEn).toMatch(/Photorealistic/i)
    }
    const unique = new Set(draft.scenes.map((s) => s.imagePromptEn))
    expect(unique.size).toBe(draft.scenes.length)
  })

  it('Cloudflare uses imagePromptEn directly without narration', () => {
    const en =
      'Photorealistic vertical 9:16. Vietnamese angler under sun umbrella beside fishing pond at midday. Watching motionless float. Eye-level. No text.'
    const prompt = buildSceneImagePrompt(
      {
        imagePromptEn: en,
        visualDescription: 'Subject: test · Action: x · Location: y',
        narration: 'Nội dung narration dài không được đưa vào ảnh.',
        screenText: 'Tiêu đề',
        sceneOrder: 1,
      },
      'cloudflare',
    )
    expect(prompt).toContain(en)
    expect(prompt).not.toMatch(/Narration context/)
    expect(prompt).not.toMatch(/Vietnamese scene note/)
    expect(prompt).not.toMatch(/Subject: test/)
  })

  it('falls back when imagePromptEn missing (legacy script)', () => {
    const prompt = buildSceneImagePrompt(
      {
        visualDescription:
          'Subject: Tay cầm cần · Action: quăng mồi · Location: hồ · Time/lighting: trưa · Camera: medium · Equipment: rod · Avoid: text',
        narration: 'Lời',
        screenText: '',
        sceneOrder: 1,
      },
      'cloudflare',
    )
    expect(prompt).toMatch(/Subject:/)
    expect(prompt).not.toMatch(/Narration context/)
  })

  it('buildGeminiImagePromptFromEn appends short hints only', () => {
    const built = buildGeminiImagePromptFromEn(
      'Photorealistic vertical 9:16. Single angler at pond. Midday. Fishing float focus. Eye-level. No text.',
    )
    expect(built).toMatch(/water physics/i)
    expect(built).not.toMatch(/Narration context/)
  })

  it('buildCloudflarePromptFromImagePromptEn keeps compact guardrail only', () => {
    const built = buildCloudflarePromptFromImagePromptEn(
      'Photorealistic vertical 9:16. Single angler at pond. Midday. Fishing float focus. Eye-level. No text.',
    )
    expect(built.split('Photorealistic').length).toBeLessThanOrEqual(3)
    expect(built).toMatch(/No readable text/i)
  })
})