import { describe, expect, it } from 'vitest'
import { formatDateTimeVn } from '@/lib/format'
import { SCRIPT_PUBLISH_TIME_TOOLTIP } from './script-timestamps'

describe('formatDateTimeVn', () => {
  it('formats UTC instant in Asia/Ho_Chi_Minh', () => {
    expect(formatDateTimeVn('2026-11-21T08:00:00.000Z')).toBe('21/11/2026 15:00')
  })

  it('returns null for missing or invalid', () => {
    expect(formatDateTimeVn(null)).toBeNull()
    expect(formatDateTimeVn('')).toBeNull()
    expect(formatDateTimeVn('not-a-date')).toBeNull()
  })
})

describe('script publish copy', () => {
  it('documents manual confirm semantics', () => {
    expect(SCRIPT_PUBLISH_TIME_TOOLTIP).toMatch(/xác nhận/)
    expect(SCRIPT_PUBLISH_TIME_TOOLTIP).toContain('đánh dấu đã đăng')
  })
})