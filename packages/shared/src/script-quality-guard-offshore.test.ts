import { describe, expect, it } from 'vitest'
import {
  deepSeaUndergroundCurrentTermError,
  offshoreReelTerminologyMismatchError,
  offshoreReelTypeMismatchError,
  reelSpindleAntiTwistClaimError,
  validateOffshoreDeepDraftText,
} from './script-quality-guard-offshore'

describe('script-quality-guard-offshore', () => {
  it('flags underground current wording on deep sea', () => {
    expect(
      deepSeaUndergroundCurrentTermError(
        'Dòng nước ngầm thường đẩy chì trôi ngang khi câu biển sâu',
        'Cảnh 2',
      ),
    ).toMatch(/dòng chảy/)
    expect(
      deepSeaUndergroundCurrentTermError('Ở tầng sâu dòng chảy có thể đẩy chì', 'Cảnh 2'),
    ).toBeNull()
  })

  it('flags wrong spindle twist claim when winding in', () => {
    expect(
      reelSpindleAntiTwistClaimError(
        'Khi thu dây, nhịp quay cần đều để tránh xoắn trục chính',
        'Cảnh 5',
      ),
    ).toMatch(/thu dây/)
    expect(
      reelSpindleAntiTwistClaimError(
        'Khi thu dây, quay tay đều có thể hạn chế xoắn dây PE',
        'Cảnh 5',
      ),
    ).toBeNull()
  })

  it('detects máy ngang labeled as spinning reel in EN', () => {
    expect(
      offshoreReelTerminologyMismatchError(
        {
          narration: 'câu ngâm biển',
          visualDescription: 'Equipment: máy câu ngang',
          imagePromptEn: 'hands on spinning reel',
        },
        4,
      ),
    ).toMatch(/conventional/)
    expect(
      offshoreReelTypeMismatchError([
        {
          narration: 'câu ngâm biển',
          visualDescription: 'Equipment: máy câu ngang',
          imagePromptEn: 'spinning reel on boat rod',
        },
      ]),
    ).toMatch(/spinning/)
  })

  it('detects mixed horizontal and spinning machine in same draft', () => {
    expect(
      offshoreReelTypeMismatchError([
        {
          narration: 'câu biển',
          visualDescription: 'Equipment: máy câu ngang',
          imagePromptEn: 'saltwater conventional overhead reel',
        },
        {
          narration: 'trên tàu',
          visualDescription: 'Equipment: máy câu đứng',
          imagePromptEn: 'spinning reel',
        },
      ]),
    ).toMatch(/máy ngang/)
  })

  it('validateOffshoreDeepDraftText aggregates', () => {
    const err = validateOffshoreDeepDraftText('Dòng nước ngầm khi ngâm biển', 'Test')
    expect(err).toBeTruthy()
  })
})