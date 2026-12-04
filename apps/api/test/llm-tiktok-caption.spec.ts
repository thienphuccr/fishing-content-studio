import { normalizeHashtagKey } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { createLlmAdapter } from '../src/modules/llm/llm.factory'
import {
  generateTikTokCaptionWithGuard,
  parseTikTokCaptionJson,
  TIKTOK_CAPTION_REGEN_MAX_ATTEMPTS,
} from '../src/modules/llm/llm-tiktok-caption'

const EP10 = {
  title: 'So sánh chi tiết dây PE 4 sợi và 8 sợi cho máy câu',
  hook: 'Dây 4 sợi hay 8 sợi bền hơn?',
  narrations: [
    'Dây 4 sợi hay 8 sợi bền hơn?',
    'Điểm khác biệt chính là số bó sợi được bện thành dây.',
    'Dây 4 sợi thường có bề mặt thô ráp hơn khi cùng cỡ dây.',
    'Dây 8 sợi thường có bề mặt tròn và mượt hơn.',
    'Khả năng chịu mài mòn còn phụ thuộc chất lượng dây và điều kiện sử dụng.',
    'Dây 8 sợi thường chạy qua khoen êm hơn và có thể hỗ trợ ném xa.',
    'Chọn đúng loại theo địa hình và kỹ thuật câu.',
  ],
}

describe('TikTok caption V2', () => {
  it('parses caption JSON', () => {
    const parsed = parseTikTokCaptionJson(
      '{"caption":"🎣 Test hook?\\n\\nÝ ngắn. Bạn thử chưa?","hashtags":["#cauca","#docau","#fishinglab"]}',
    )
    expect(parsed.caption).toMatch(/\?/)
    expect(parsed.hashtags).toHaveLength(3)
  })

  it('rejects invalid JSON shape', () => {
    expect(() => parseTikTokCaptionJson('{"caption":""}')).toThrow()
  })

  it('generates guarded caption with fake LLM', async () => {
    const llm = createLlmAdapter('fake')
    const res = await generateTikTokCaptionWithGuard(llm, EP10)
    expect(['gemini', 'fallback']).toContain(res.source)
    expect(res.caption).toMatch(/\?/)
    expect(res.caption.toLowerCase()).not.toMatch(/luôn.*bền hơn/)
    expect(res.hashtags.length).toBeGreaterThanOrEqual(3)
    expect(res.hashtags.some((h) => normalizeHashtagKey(h) === 'fishinglab')).toBe(true)
  })

  it('falls back when fake returns weak caption', async () => {
    const prev = process.env.FAKE_LLM_FAIL
    process.env.FAKE_LLM_FAIL = 'caption_weak'
    try {
      const llm = createLlmAdapter('fake')
      const res = await generateTikTokCaptionWithGuard(llm, EP10)
      expect(res.source).toBe('fallback')
      expect(res.caption).toMatch(/\?/)
    } finally {
      process.env.FAKE_LLM_FAIL = prev
    }
  })

  it('limits retry attempts', () => {
    expect(TIKTOK_CAPTION_REGEN_MAX_ATTEMPTS).toBeLessThanOrEqual(3)
  })
})