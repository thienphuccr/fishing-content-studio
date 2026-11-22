import { describe, expect, it } from 'vitest'
import { formatTikTokPostCopy } from './tiktok-post'

describe('formatTikTokPostCopy', () => {
  it('joins caption and hashtags for TikTok paste', () => {
    expect(formatTikTokPostCopy('Buổi câu đêm ven bờ.', ['#cauca', 'fishingvietnam'])).toBe(
      'Buổi câu đêm ven bờ.\n\n#cauca #fishingvietnam',
    )
  })

  it('returns empty when both missing', () => {
    expect(formatTikTokPostCopy('', [])).toBe('')
  })

  it('supports caption-only legacy scripts', () => {
    expect(formatTikTokPostCopy('Chỉ có caption.', [])).toBe('Chỉ có caption.')
  })
})