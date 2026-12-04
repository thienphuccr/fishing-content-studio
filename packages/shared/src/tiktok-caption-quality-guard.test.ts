import { describe, expect, it } from 'vitest'
import { buildSafeTikTokCaptionFallback } from './tiktok-caption-fallback'
import {
  hasOpeningHook,
  validateTikTokCaptionAndHashtagsV2,
  validateTikTokCaptionV2,
  validateTikTokHashtagsV2,
} from './tiktok-caption-quality-guard'

const DEEP_SEA: Parameters<typeof validateTikTokCaptionV2>[1] = {
  title: 'Kỹ thuật câu ngâm biển sâu 100–150 m',
  hook: 'Câu ngâm sâu — nhịp khác hẳn câu ven bờ.',
  narrations: [
    'Ở 100–150m, áp suất và dòng chảy không giống tầng nông.',
    'Chọn lb và nhịp kéo phụ thuộc loại mồi và máy.',
    'Anh em hay kiểm tra gì trước khi xuống độ sâu?',
  ],
}

const EP10: Parameters<typeof validateTikTokCaptionV2>[1] = {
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

const GOOD_EP10_CAPTION = `🎣 Dây PE 4 hay PE 8 – loại nào phù hợp với cách câu của bạn?

PE 8 thường mượt hơn khi cùng cỡ, nhưng số bó sợi không quyết định hết về độ bền. Anh em đang dùng loại nào?`

describe('tiktok-caption-quality-guard', () => {
  it('accepts situation/technique opener without question mark (câu ngâm biển)', () => {
    const opener = 'Câu ngâm biển 100–150 m: nhịp và lb không giống câu ven bờ'
    expect(hasOpeningHook(opener)).toBe(true)
    const caption = `${opener}

Ở độ sâu đó dòng và áp suất đòi hỏi setup khác. Anh em hay chỉnh nhịp thế nào?`
    expect(validateTikTokCaptionV2(caption, DEEP_SEA)).toBeNull()
  })

  it('accepts question-style hook', () => {
    expect(hasOpeningHook('🎣 PE 4 hay PE 8 – loại nào phù hợp?')).toBe(true)
  })

  it('accepts comparison opener', () => {
    expect(hasOpeningHook('Câu ngâm sâu hay câu nổi — nhiều người chọn sai nhịp đầu')).toBe(true)
  })

  it('rejects unrelated generic opener', () => {
    expect(hasOpeningHook('Phân tích chi tiết kỹ thuật trong video hôm nay')).toBe(false)
  })

  it('rejects boring technical opener', () => {
    expect(
      validateTikTokCaptionV2(
        'Phân tích cấu trúc bện, độ tròn và độ bền thực tế giữa dây PE 4 sợi và 8 sợi trong câu cá. Bạn xem nhé?',
        EP10,
      ),
    ).toMatch(/mở đầu/)
  })

  it('rejects absolute PE claims', () => {
    expect(
      validateTikTokCaptionV2(
        '🎣 PE 4 hay 8? PE 4 chắc chắn chịu mài mòn tốt hơn 8 sợi mọi lúc. Bạn tin không?',
        EP10,
      ),
    ).toMatch(/mài|tuyệt đối|Caption/)
  })

  it('accepts hedged EP10-style caption', () => {
    expect(validateTikTokCaptionV2(GOOD_EP10_CAPTION, EP10)).toBeNull()
    const tags = ['#daype', '#docau', '#maycau', '#fishinggear', '#fishinglab']
    expect(validateTikTokCaptionAndHashtagsV2(GOOD_EP10_CAPTION, tags, EP10)).toBeNull()
  })

  it('rejects duplicate and banned hashtags', () => {
    expect(validateTikTokHashtagsV2(['#cauca', '#cauca', '#docau', '#fishinglab'])).toMatch(/trùng/)
    expect(validateTikTokHashtagsV2(['#fyp', '#cauca', '#docau', '#fishinglab'])).toMatch(/spam/)
  })

  it('rejects PE8 cast-superiority phrasing without hedge', () => {
    const bad = `🎣 PE 4 hay 8 — bạn chọn loại nào?

PE 8 sợi mượt và dễ ném xa hơn khi ra hồ câu. Anh em đang dùng gì?`
    expect(validateTikTokCaptionV2(bad, EP10)).toMatch(/ném|hồ|bối cảnh/)
  })

  it('requires FishingLab and topic tags for EP10', () => {
    expect(validateTikTokHashtagsV2(['#cauca', '#docau', '#fishingvietnam'], EP10)).toMatch(/FishingLab/)
    expect(
      validateTikTokHashtagsV2(['#fishinglab', '#daype', '#maycau', '#docau'], EP10),
    ).toBeNull()
  })

  it('requires #fishandtree for FT EP12', () => {
    const ft12 = { ...EP10, title: 'FT #12 — Chọn dây PE', episodeNumber: 12 as const }
    expect(validateTikTokHashtagsV2(['#fishinglab', '#daype', '#maycau', '#docau'], ft12)).toMatch(/fishandtree/i)
    expect(
      validateTikTokHashtagsV2(['#fishandtree', '#daype', '#maycau', '#docau'], ft12),
    ).toBeNull()
  })

  it('rejects invented lake context for gear-only script', () => {
    const gearScript = {
      title: 'Chọn lb dây PE cho máy câu',
      hook: 'Lb dây chọn thế nào?',
      narrations: ['PE cùng lb mới so sánh được.', 'Máy câu cần khớp lb dây.'],
    }
    expect(
      validateTikTokCaptionV2(
        '🎣 Chọn lb dây sao cho đúng?\n\nNhiều anh em ra hồ mới phát hiện lb không khớp máy. Bạn hay setup thế nào?',
        gearScript,
      ),
    ).toMatch(/bối cảnh/)
  })

  it('fallback for EP10 is hedged and has question', () => {
    const fb = buildSafeTikTokCaptionFallback(EP10)
    expect(fb.caption).toMatch(/\?/)
    expect(fb.caption.toLowerCase()).not.toMatch(/luôn.*bền/)
    expect(fb.hashtags.some((h) => h.toLowerCase().includes('daype'))).toBe(true)
    expect(validateTikTokCaptionAndHashtagsV2(fb.caption, fb.hashtags, EP10)).toBeNull()
  })
})