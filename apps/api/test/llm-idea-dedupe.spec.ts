import { describe, expect, it } from 'vitest'
import { filterDuplicateIdeaSuggestions } from '../src/modules/llm/llm-idea-dedupe'

describe('filterDuplicateIdeaSuggestions', () => {
  it('drops titles matching existing ideas and duplicates inside batch', () => {
    const rows = [
      { title: 'Câu đêm ven sông', hook: 'Đèn đầu cần sáng' },
      { title: '  câu đêm ven sông ', hook: 'Khác hook' },
      { title: 'Nuôi cá mới', hook: 'Mở bằng ẩn số' },
    ]
    const filtered = filterDuplicateIdeaSuggestions(rows, ['Câu đêm ven sông'], [])
    expect(filtered).toHaveLength(1)
    expect(filtered[0].title).toBe('Nuôi cá mới')
  })

  it('drops hooks too similar to existing descriptions', () => {
    const filtered = filterDuplicateIdeaSuggestions(
      [{ title: 'Tiêu đề mới', hook: 'Hook quen thuộc' }],
      [],
      ['Hook quen thuộc'],
    )
    expect(filtered).toHaveLength(0)
  })
})