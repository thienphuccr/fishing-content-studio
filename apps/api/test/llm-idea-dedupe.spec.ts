import { describe, expect, it } from 'vitest'
import { filterDuplicateIdeaSuggestions } from '../src/modules/llm/llm-idea-dedupe'

const row = (
  title: string,
  angle: string,
  hook?: string,
): { title: string; contentAngle: string; hook?: string } => ({
  title,
  contentAngle: angle,
  hook,
})

describe('filterDuplicateIdeaSuggestions (5.8.9)', () => {
  it('drops exact title+angle pair and duplicate specific angles', () => {
    const angle = 'Quan sát mồi và dòng nước trước khi thả nhịp đầu tiên'
    const filtered = filterDuplicateIdeaSuggestions(
      [
        row('Câu đêm ven sông', angle, 'Đèn pin trước khi thả mồi'),
        row('Tiêu đề khác', angle, 'Thử soi mặt nước trước khi thả'),
      ],
      [row('Câu đêm ven sông', angle)],
    )
    expect(filtered).toHaveLength(0)
  })

  it('allows same topic title with different contentAngle', () => {
    const filtered = filterDuplicateIdeaSuggestions(
      [
        row('Câu đêm ven sông', 'Sai nhịp thả mồi', 'Hook một'),
        row('Câu đêm ven sông', 'Sai loại mồi ban đêm', 'Hook hai'),
      ],
      [],
    )
    expect(filtered).toHaveLength(2)
  })

  it('drops only exact same specific hook', () => {
    const hook = 'Dòng xiết khiến chì trôi — xem setup'
    const filtered = filterDuplicateIdeaSuggestions(
      [row('Tiêu đề mới', 'Góc hoàn toàn mới cho vấn đề khác', hook)],
      [{ title: 'Khác', hook }],
    )
    expect(filtered).toHaveLength(0)
  })

  it('keeps different problems with same generic contentAngle phrase', () => {
    const filtered = filterDuplicateIdeaSuggestions(
      [
        row('Vì sao trôi chì khi câu đáy?', 'Mẹo thực tế', 'Hook một'),
        row('Cá ngoi mặt sau cho ăn', 'Mẹo thực tế', 'Hook hai'),
      ],
      [],
    )
    expect(filtered).toHaveLength(2)
  })

  it('keeps hooks with similar structure but different wording', () => {
    const filtered = filterDuplicateIdeaSuggestions(
      [
        row('Vấn đề A', 'Góc khai thác cụ thể số một cho chủ đề', 'Đêm nay thử nhịp chậm ven bờ.'),
        row('Vấn đề B', 'Góc khai thác cụ thể số hai cho chủ đề', 'Sáng nay thử nhịp chậm ven bờ.'),
      ],
      [],
    )
    expect(filtered).toHaveLength(2)
  })

  it('drops duplicate specific contentAngle across different titles', () => {
    const angle = 'So sánh chì tròn và chì dẹt khi dòng đổi hướng mạnh'
    const filtered = filterDuplicateIdeaSuggestions(
      [
        row('Tiêu đề A', angle, 'Hook 1'),
        row('Tiêu đề B', angle, 'Hook 2'),
      ],
      [],
    )
    expect(filtered).toHaveLength(1)
  })
})