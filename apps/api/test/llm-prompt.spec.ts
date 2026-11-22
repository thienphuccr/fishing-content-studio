import { CONTENT_PILLARS } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildScriptDraftPrompt, buildSuggestIdeasPrompt } from '../src/modules/llm/llm.prompt'

describe('LLM prompts (5.7.1)', () => {
  it('includes all five content pillars in suggest prompt', () => {
    const prompt = buildSuggestIdeasPrompt({ count: 2, generateCount: 4, existingTitles: [] })
    for (const pillar of CONTENT_PILLARS) {
      expect(prompt).toContain(pillar)
    }
    expect(prompt).toContain('~15–60s')
    expect(prompt).toContain('FAQ')
    expect(prompt).toContain('đúng 4')
    expect(prompt).toContain('Cần cứng hơn')
    expect(prompt).toContain('contentAngle')
    expect(prompt).toContain('FISHING_TIPS')
  })

  it('embeds pillar guide in draft prompt when pillar set', () => {
    const prompt = buildScriptDraftPrompt({
      topic: 'Thả lưỡi đúng tầng',
      pillar: 'FISH_DISCOVERY',
      category: 'FISH_SPECIES',
    })
    expect(prompt).toContain('FISH_DISCOVERY')
    expect(prompt).toContain('Khám phá & sinh học cá')
    expect(prompt).toContain('sceneVisual')
    expect(prompt).toContain('title (BẮT BUỘC)')
  })

  it('includes structured Idea block and TikTok rules when ideaContext set', () => {
    const prompt = buildScriptDraftPrompt({
      topic: 'Câu đêm',
      ideaContext: {
        title: 'Câu đêm ven đê',
        contentAngle: 'Một mồi, một tầng',
        targetAudience: 'Cần thủ mới',
        pillar: 'FISHING',
      },
      targetDurationSec: 30,
      maxScenes: 7,
      visualStyle: 'CINEMATIC_3D',
      targetSceneCount: 7,
    })
    expect(prompt).toContain('Bối cảnh Idea')
    expect(prompt).toContain('Câu đêm ven đê')
    expect(prompt).toContain('≤220 ký tự')
    expect(prompt).toContain('3–5')
  })
})