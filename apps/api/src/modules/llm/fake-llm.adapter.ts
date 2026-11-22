import type { LlmAdapter, LlmDraft, LlmDraftInput } from './llm.types'

export class FakeLlmAdapter implements LlmAdapter {
  async generateDraft(input: LlmDraftInput): Promise<unknown> {
    const fail = process.env.FAKE_LLM_FAIL
    if (fail === 'invalid_json') return 'not-json'
    if (fail === 'missing_field') return { title: 'Thiếu hook', scenes: [] }
    if (fail === 'bad_scene_count') {
      return {
        title: 'Hai cảnh',
        hook: 'Hook ngắn',
        cta: 'Theo dõi để xem buổi câu sau.',
        caption: 'Clip câu đêm ven bờ.',
        hashtags: ['#cauca'],
        scenes: [
          { narration: 'Cảnh một.', visualDescription: 'Bờ đêm.', screenText: '' },
          { narration: 'Cảnh hai.', visualDescription: 'Máy câu.', screenText: '' },
        ],
      }
    }
    if (fail === 'too_long') {
      const long = 'Lời thoại dài cố ý để vượt hạn mức. '.repeat(8).slice(0, 210)
      return {
        title: 'Quá dài',
        hook: 'Hook',
        cta: 'CTA',
        caption: 'Caption',
        hashtags: ['#cauca'],
        scenes: [
          { narration: long, visualDescription: 'A', screenText: '' },
          { narration: long, visualDescription: 'B', screenText: '' },
          { narration: long, visualDescription: 'C', screenText: '' },
          { narration: long, visualDescription: 'D', screenText: '' },
        ],
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
    return buildFakeDraft(input.topic)
  }
}

export function buildFakeDraft(topic: string): LlmDraft {
  const subject = topic.trim() || 'câu mực đêm'
  return {
    title: `Câu đêm: ${subject}`.slice(0, 80),
    hook: 'Đêm gió nhẹ, thử một nhịp chậm ven bờ.',
    cta: 'Bạn hay câu giờ nào? Bình luận để mình ghi nhận, không hứa dính cá.',
    caption: `Bản nháp kịch bản về ${subject}. Hãy sửa lời trước khi dựng video.`,
    hashtags: ['#cauca', '#caudem', '#fishing'],
    scenes: [
      {
        narration: 'Tối nay mình ra bờ thử nhịp chậm, không vội.',
        visualDescription: 'Cảnh bờ đêm, đèn pin chiếu mặt nước, không cần chữ số liệu.',
        screenText: 'Câu đêm ven bờ',
      },
      {
        narration: 'Chọn chỗ đứng vững, kiểm tra dây và lưỡi trước khi thả.',
        visualDescription: 'Cận cảnh tay kiểm tra dây, máy, không zoom thông số kỹ thuật.',
        screenText: '',
      },
      {
        narration: 'Thả mồi, chờ tín hiệu. Có thể không có cá, vẫn quan sát nước.',
        visualDescription: 'Cần hơi cong nhẹ, mặt nước lặng, giữ góc 9:16.',
        screenText: '',
      },
      {
        narration: 'Nếu có giật thì nâng cần từ từ. Không chắc kết quả, chỉ ghi nhận cảm giác.',
        visualDescription: 'Cảnh thu dây, thùng cá hoặc tay không, tùy footage có sẵn.',
        screenText: '',
      },
    ],
  }
}
