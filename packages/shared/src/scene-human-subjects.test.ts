import { describe, expect, it } from 'vitest'
import { buildVisualConsistencyV2CopyBrief, sceneOmitsHumanSubjects } from './visual-consistency-v2'

describe('sceneOmitsHumanSubjects', () => {
  it('detects Avoid không người without no anglers in English prompt', () => {
    const visual =
      'Subject: Cấu trúc bện PE macro · Avoid: no text, không người, không đồ đo đạc'
    const prompt =
      'Photorealistic macro of 4-strand and 8-strand PE braid on outdoor tackle bench, natural light'
    expect(sceneOmitsHumanSubjects(visual, prompt)).toBe(true)
  })

  it('copy brief lists macro no-human scenes with explicit no-angler prompts', () => {
    const ep10Like = [
      {
        sceneOrder: 1,
        visualDescription: 'Subject: Hai cuộn dây · Avoid: không người',
        imagePromptEn: 'two PE spools on bench, no anglers',
        narration: 'x',
      },
      {
        sceneOrder: 2,
        visualDescription:
          'Subject: Cấu trúc bện PE macro · Avoid: no text, không người, không đồ đo đạc',
        imagePromptEn: '4-strand and 8-strand PE braid macro on outdoor bench',
        narration: 'x',
      },
      {
        sceneOrder: 3,
        visualDescription: 'Subject: Tay cần thủ nam',
        imagePromptEn: 'young Vietnamese man angler',
        narration: 'x',
      },
      {
        sceneOrder: 5,
        visualDescription: 'Subject: Đoạn dây · Avoid: không người',
        imagePromptEn: 'PE line on rock, no anglers',
        narration: 'x',
      },
    ]
    const brief = buildVisualConsistencyV2CopyBrief(ep10Like)
    expect(brief).toContain('scene_01, scene_02, scene_05')
  })

  it('does not flag hands-only optional as no-human', () => {
    expect(
      sceneOmitsHumanSubjects(
        'Subject: Khoen · Avoid: không toàn thân người',
        'rod guides, hands only optional at grip',
      ),
    ).toBe(false)
  })
})