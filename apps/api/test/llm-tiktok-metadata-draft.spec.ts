import { describe, expect, it } from 'vitest'
import { validateDraftTikTokMetadata } from '../src/modules/llm/llm-tiktok-metadata'
import type { LlmDraft } from '../src/modules/llm/llm.types'

function minimalDraft(overrides: Partial<LlmDraft>): LlmDraft {
  return {
    title: 'Kỹ thuật câu ngâm biển sâu 100–150 m',
    hook: 'Câu ngâm sâu — khác hẳn câu ven.',
    cta: 'Theo dõi để xem thêm kỹ thuật biển.',
    caption: `Video về câu ngâm tầng sâu: lb và nhịp kéo dễ chọn sai nếu chỉ quen câu ven bờ.

Ở 100–150m dòng và áp suất khác hẳn. Anh em hay setup nhịp thế nào khi câu ngâm?`,
    hashtags: ['#FishingLab', '#cauca', '#docau', '#caucabien'],
    scenes: [
      {
        narration: 'Ở độ sâu 100m, dòng chảy và áp suất ảnh hưởng nhịp kéo.',
        visualDescription: 'Subject: sea. Action: line. Location: boat. Time/lighting: day. Camera: close. Equipment: rod. Avoid: crowd.',
        imagePromptEn: 'Deep sea fishing line tension close-up daylight photorealistic no logos',
        screenText: '',
      },
      {
        narration: 'Chọn lb và nhịp phù hợp trước khi kéo sâu.',
        visualDescription: 'Subject: reel. Action: turn. Location: boat. Time/lighting: day. Camera: macro. Equipment: reel. Avoid: text.',
        imagePromptEn: 'Reel drag setting close-up photorealistic',
        screenText: '',
      },
      {
        narration: 'Bạn hay xử lý dòng chảy thế nào khi câu ngâm?',
        visualDescription: 'Subject: gauge. Action: read. Location: boat. Time/lighting: day. Camera: mid. Equipment: gauge. Avoid: logos.',
        imagePromptEn: 'Depth line gauge on boat photorealistic',
        screenText: '',
      },
    ],
    ...overrides,
  }
}

describe('validateDraftTikTokMetadata caption repair', () => {
  it('sửa caption khi thiếu hook mở đầu bằng fallback an toàn', () => {
    const draft = minimalDraft({})
    expect(() => validateDraftTikTokMetadata(draft)).not.toThrow()
    expect(draft.caption).toMatch(/\?/)
    expect(draft.caption.toLowerCase()).not.toMatch(/^phân tích/)
    expect(draft.hashtags.map((h) => h.toLowerCase())).toContain('#fishinglab')
  })
})