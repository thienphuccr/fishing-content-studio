import { describe, expect, it } from 'vitest'
import {
  buildVisualConsistencyV2CopyBrief,
  sceneOmitsHumanSubjects,
  scriptHasExplicitCharacterProfile,
} from './visual-consistency-v2'

describe('visual-consistency-v2', () => {
  it('detects explicit A/B character profile', () => {
    const text = 'Cần thủ A áo navy phao đỏ · Cần thủ B olive'
    expect(scriptHasExplicitCharacterProfile(text)).toBe(true)
    const brief = buildVisualConsistencyV2CopyBrief([
      {
        sceneOrder: 1,
        visualDescription: text,
        imagePromptEn: 'angler A navy shirt',
        narration: 'test',
      },
    ])
    expect(brief).toContain('CHARACTER LOCK')
    expect(brief).not.toContain('nam trung niên')
  })

  it('suggests diverse defaults when no explicit profile', () => {
    const brief = buildVisualConsistencyV2CopyBrief([
      {
        sceneOrder: 1,
        visualDescription: 'Subject: Người câu',
        imagePromptEn: 'angler at lake',
        narration: 'test',
      },
    ])
    expect(brief).toContain('Visual Consistency V2')
    expect(brief).toContain('22–30')
    expect(brief).toContain('40%')
    expect(brief).toContain('Sport Fishing')
    expect(brief).toContain('Experienced Angler')
    expect(brief).not.toContain('CHARACTER LOCK')
  })

  it('omits outfit diversity rotation when profile is locked', () => {
    const brief = buildVisualConsistencyV2CopyBrief([
      {
        sceneOrder: 1,
        visualDescription: 'Cần thủ A áo navy phao đỏ',
        imagePromptEn: 'angler A navy shirt',
        narration: 'test',
      },
    ])
    expect(brief).toContain('Không áp gợi ý luân phiên')
    expect(brief).not.toContain('Sport Fishing')
    expect(brief).not.toContain('~40% nữ trẻ')
  })

  it('flags underwater scenes without humans', () => {
    expect(
      sceneOmitsHumanSubjects(
        'Subject: Địa hình đáy · Location: Dưới nước · Equipment: Không có người',
        'underwater lake bottom contour',
      ),
    ).toBe(true)
    const brief = buildVisualConsistencyV2CopyBrief([
      {
        sceneOrder: 2,
        visualDescription:
          'Subject: Địa hình đáy · Location: Dưới nước cùng hồ · Equipment: Không có người',
        imagePromptEn: 'Photorealistic documentary underwater photography',
        narration: 'x',
      },
    ])
    expect(brief).toContain('scene_02')
    expect(brief).toContain('KHÔNG thêm cần thủ')
  })

  it('includes multi-platform cover layout rules in copy brief', () => {
    const brief = buildVisualConsistencyV2CopyBrief([
      {
        sceneOrder: 1,
        visualDescription: 'Subject: Cá',
        imagePromptEn: 'fish underwater',
        narration: 'test',
      },
    ])
    expect(brief).toContain('cover.png')
    expect(brief).toContain('25%–32%')
    expect(brief).toContain('34%–54%')
    expect(brief).toContain('1:1, 3:4 hoặc 4:5')
  })

  it('does not flag angler scenes as no-human', () => {
    expect(
      sceneOmitsHumanSubjects('Subject: Cần thủ A', 'angler A navy shirt'),
    ).toBe(false)
  })
})