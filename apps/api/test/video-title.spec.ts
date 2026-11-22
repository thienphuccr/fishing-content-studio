import { describe, expect, it } from 'vitest'
import {
  UNNAMED_VIDEO_LABEL,
  resolveVideoDisplayTitle,
  resolveVideoTitleSnapshot,
} from '@fcs/shared'

describe('video naming (5.7.15)', () => {
  it('snapshot prefers idea over script', () => {
    expect(
      resolveVideoTitleSnapshot({ ideaTitle: 'Chủ đề gốc', scriptTitle: 'TikTok: nội bộ' }),
    ).toBe('Chủ đề gốc')
    expect(resolveVideoTitleSnapshot({ scriptTitle: 'Chỉ kịch bản' })).toBe('Chỉ kịch bản')
    expect(resolveVideoTitleSnapshot({ footageName: 'clip-dem.mp4' })).toBe('clip-dem.mp4')
  })

  it('display prefers stored job title then idea/script/footage', () => {
    expect(
      resolveVideoDisplayTitle({
        jobVideoTitle: ' Tên cũ ',
        ideaTitle: 'Mới',
        scriptTitle: 'Script',
      }),
    ).toBe('Tên cũ')
    expect(
      resolveVideoDisplayTitle({
        ideaTitle: 'Từ ý tưởng',
        scriptTitle: 'Script',
      }),
    ).toBe('Từ ý tưởng')
    expect(resolveVideoDisplayTitle({ scriptTitle: 'Kịch bản' })).toBe('Kịch bản')
    expect(resolveVideoDisplayTitle({ footageName: 'raw.mp4' })).toBe('raw.mp4')
    expect(resolveVideoDisplayTitle({})).toBe(UNNAMED_VIDEO_LABEL)
  })
})