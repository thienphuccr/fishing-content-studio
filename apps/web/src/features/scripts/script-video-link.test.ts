import { describe, expect, it } from 'vitest'
import { scriptVideoStatusLabel, scriptVideoViewPath } from './script-video-link'

describe('script-video-link', () => {
  it('labels video counts', () => {
    expect(scriptVideoStatusLabel(0)).toBe('Chưa có video')
    expect(scriptVideoStatusLabel(1)).toBe('Đã có 1 video')
    expect(scriptVideoStatusLabel(2)).toBe('Đã có 2 video')
  })

  it('routes view actions', () => {
    expect(scriptVideoViewPath({ id: 's1', videoCount: 0 })).toBeNull()
    expect(scriptVideoViewPath({ id: 's1', videoCount: 1, linkedVideoId: 'v1' })).toBe('/video/v1')
    expect(scriptVideoViewPath({ id: 's1', videoCount: 2 })).toBe('/video?scriptId=s1')
  })
})