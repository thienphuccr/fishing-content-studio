import { describe, expect, it } from 'vitest'
import {
  buildCharacterLockImagePromptSuffix,
  detectCharacterProfileConflicts,
  parseVisualBibleFromIntroduction,
  resolveCharacterProfileLock,
} from './character-profile-v2'
import { buildVisualConsistencyV2CopyBrief } from './visual-consistency-v2'
import { sceneOmitsHumanSubjects } from './scene-human-subjects'

const FEMALE_BIBLE = `Bản nháp AI.

VISUAL_BIBLE (giữ nhất quán giữa các cảnh):
Bối cảnh: Bờ hồ nước ngọt Việt Nam
Thời gian/ánh sáng: Sáng muộn
Chủ thể: Cần thủ nữ Việt Nam 22–28 tuổi, năng động, phong cách Sport Fishing
Thiết bị: Cần phao, hộp mồi
Phong cách hình: photorealistic documentary
Nhất quán: Cùng khuôn mặt, tóc, trang phục và phụ kiện mọi cảnh có người
Phong cách hình: DOC · Thời lượng auto ~40s, 6 cảnh.`

const MALE_SCENE = {
  sceneOrder: 1,
  visualDescription: 'Subject: Cần thủ · Location: bờ hồ',
  imagePromptEn: 'Photorealistic, young man angler in sport shirt at lake, vertical 9:16',
  narration: 'test',
}

const FEMALE_SCENE = {
  sceneOrder: 1,
  visualDescription: 'Subject: Cần thủ nữ · Location: bờ hồ',
  imagePromptEn: 'Vietnamese woman angler mid-20s sport fishing outfit at lake, vertical 9:16',
  narration: 'test',
}

const DUAL_SCENE = {
  sceneOrder: 1,
  visualDescription: 'Subject: Cần thủ A và B · Equipment: A navy phao đỏ; B olive phao xanh',
  imagePromptEn: 'two float anglers A navy B olive on lake shore',
  narration: 'test',
}

const NO_HUMAN = {
  sceneOrder: 2,
  visualDescription: 'Subject: Địa hình đáy · Location: Dưới nước · Equipment: Không có người',
  imagePromptEn: 'underwater lake bottom, no anglers',
  narration: 'test',
}

describe('character-profile-v2', () => {
  it('parses VISUAL_BIBLE from introduction', () => {
    const bible = parseVisualBibleFromIntroduction(FEMALE_BIBLE)
    expect(bible?.mainSubject).toMatch(/nữ/)
    expect(bible?.consistencyNotes).toMatch(/khuôn mặt/)
  })

  it('locks young female profile from bible', () => {
    const lock = resolveCharacterProfileLock(FEMALE_BIBLE, [FEMALE_SCENE])
    expect(lock.locked).toBe(true)
    expect(lock.sources).toContain('visual_bible')
    expect(lock.gender).toBe('female')
    expect(lock.characterCount).toBeNull()
  })

  it('locks young male from scene english', () => {
    const lock = resolveCharacterProfileLock('', [MALE_SCENE])
    expect(lock.locked).toBe(true)
    expect(lock.gender).toBe('male')
  })

  it('locks dual characters A/B', () => {
    const lock = resolveCharacterProfileLock('', [DUAL_SCENE])
    expect(lock.locked).toBe(true)
    expect(lock.gender).toBe('dual')
    expect(lock.characterCount).toBe(2)
  })

  it('does not lock generic bible without scene detail', () => {
    const intro = `VISUAL_BIBLE (giữ nhất quán giữa các cảnh):
Chủ thể: Cần thủ có kinh nghiệm
Nhất quán: Giữ bối cảnh hồ`
    const lock = resolveCharacterProfileLock(intro, [
      {
        sceneOrder: 1,
        visualDescription: 'Subject: Người câu · Location: hồ',
        imagePromptEn: 'angler at calm lake photorealistic',
        narration: 'x',
      },
    ])
    expect(lock.locked).toBe(false)
  })

  it('copy brief uses CHARACTER LOCK and omits 40/40/20 for locked female', () => {
    const brief = buildVisualConsistencyV2CopyBrief([FEMALE_SCENE], { introduction: FEMALE_BIBLE })
    expect(brief).toContain('CHARACTER LOCK')
    expect(brief).toContain('VISUAL_BIBLE')
    expect(brief).toContain('22–28')
    expect(brief).not.toContain('~40% nam trẻ')
  })

  it('warns when female lock conflicts with male imagePromptEn', () => {
    const lock = resolveCharacterProfileLock(FEMALE_BIBLE, [MALE_SCENE])
    const conflicts = detectCharacterProfileConflicts(lock, [MALE_SCENE])
    expect(conflicts.some((c) => c.includes('scene_01') && c.includes('nam'))).toBe(true)
    const brief = buildVisualConsistencyV2CopyBrief([MALE_SCENE], { introduction: FEMALE_BIBLE })
    expect(brief).toContain('CẢNH BÁO')
  })

  it('no character suffix on no-human scenes', () => {
    const lock = resolveCharacterProfileLock(FEMALE_BIBLE, [FEMALE_SCENE, NO_HUMAN])
    expect(sceneOmitsHumanSubjects(NO_HUMAN.visualDescription, NO_HUMAN.imagePromptEn)).toBe(true)
    expect(buildCharacterLockImagePromptSuffix(lock, NO_HUMAN)).toBe('')
    expect(buildCharacterLockImagePromptSuffix(lock, FEMALE_SCENE)).toMatch(/woman|female|nữ/i)
  })

  it('open profile keeps diversity block', () => {
    const brief = buildVisualConsistencyV2CopyBrief([
      {
        sceneOrder: 1,
        visualDescription: 'Subject: Cá · Location: hồ',
        imagePromptEn: 'fish in lake',
        narration: 'x',
      },
    ])
    expect(brief).toContain('~40%')
    expect(brief).not.toContain('CHARACTER LOCK')
  })
})