import { describe, expect, it } from 'vitest'
import {
  isCaptionMetadataPipelineError,
  userFacingGenerateDraftFailure,
} from '../src/modules/scripts/generate-draft-user-message'

describe('userFacingGenerateDraftFailure', () => {
  it('map lỗi caption hook sang thông báo dễ hiểu', () => {
    const msg = userFacingGenerateDraftFailure(
      'Thiếu hook mở đầu — ưu tiên câu hỏi hoặc so sánh gắn chủ đề.',
      'tiktok_metadata',
    )
    expect(msg).toBe('AI đã tạo kịch bản nhưng phần mở đầu chưa đạt yêu cầu. Vui lòng thử lại.')
  })

  it('nhận diện lỗi caption để regen', () => {
    expect(isCaptionMetadataPipelineError('Thiếu hook mở đầu —')).toBe(true)
    expect(isCaptionMetadataPipelineError('Hook metadata quá dài')).toBe(false)
  })
})