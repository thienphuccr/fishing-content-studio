import { describe, expect, it } from 'vitest'
import { videoTransitionPresetLabel } from './video-transition-preset-labels'

describe('videoTransitionPresetLabel', () => {
  it('maps light_rotate to Fade nhanh', () => {
    expect(videoTransitionPresetLabel('light_rotate')).toBe('Fade nhanh')
  })

  it('defaults missing preset to gentle label', () => {
    expect(videoTransitionPresetLabel(undefined)).toBe('Nhẹ nhàng (mặc định)')
  })
})