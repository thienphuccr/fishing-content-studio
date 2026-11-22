import { describe, expect, it } from 'vitest'
import { isSameCoreIdeaTopic } from '../src/modules/llm/llm-idea-topic-similarity'

describe('idea topic similarity', () => {
  it('treats hot midday bite topics as same core problem', () => {
    const a = {
      title: 'Cá không ăn mồi khi trời nóng',
      hook: 'Nắng gắt mà phao chìm',
      contentAngle: 'Giải thích nhiệt và oxy tầng mặt giữa trưa',
    }
    const b = {
      title: 'Vì sao giữa trưa cá ít cắn câu?',
      hook: 'Trưa nắng — nhiều khi cá lì',
      contentAngle: 'Quan sát bọt và nhịp thả khi nước ấm',
    }
    expect(isSameCoreIdeaTopic(a, b)).toBe(true)
  })

  it('keeps same fish species with different problems', () => {
    const a = {
      title: 'Betta không ăn sau khi đổi bể',
      contentAngle: 'Theo dõi stress và nhịp cho ăn lại sau đổi môi trường',
    }
    const b = {
      title: 'Betta nổi mép — thiếu oxy hay stress?',
      contentAngle: 'Phân biệt hành vi nổi mép và mức oxy khi sục yếu',
    }
    expect(isSameCoreIdeaTopic(a, b)).toBe(false)
  })
})