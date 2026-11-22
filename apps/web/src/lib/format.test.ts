import { describe, expect, it } from 'vitest'
import {
  dayKeyFromDate,
  dayKeyLocal,
  formatBytes,
  formatDateTimeVn,
  formatDurationFromMs,
  formatDurationLabel,
  todayInput,
  toDateInput,
} from './format'

describe('local calendar dates', () => {
  it('keys a Date with local Y-M-D, not UTC', () => {
    const local = new Date(2026, 10, 20, 23, 30, 0)
    expect(dayKeyFromDate(local)).toBe('2026-11-20')
  })

  it('maps ISO timestamps to the local calendar day', () => {
    const localMidnightPlus = new Date(2026, 10, 21, 0, 30, 0)
    const iso = localMidnightPlus.toISOString()
    expect(dayKeyLocal(iso)).toBe('2026-11-21')
    expect(toDateInput(iso)).toBe('2026-11-21')
  })

  it('returns today in the local timezone', () => {
    expect(todayInput()).toBe(dayKeyFromDate(new Date()))
  })
})

describe('formatDateTimeVn', () => {
  it('uses Asia/Ho_Chi_Minh', () => {
    expect(formatDateTimeVn('2026-11-21T08:00:00.000Z')).toBe('21/11/2026 15:00')
  })
})

describe('formatBytes and duration', () => {
  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('—')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB')
  })

  it('formats short durations in Vietnamese', () => {
    expect(formatDurationLabel(12)).toBe('12 giây')
    expect(formatDurationLabel(60)).toBe('1 phút')
    expect(formatDurationLabel(75)).toBe('1 phút 15 giây')
  })

  it('converts Footage durationMs before labeling (4B regression)', () => {
    expect(formatDurationFromMs(12817)).toBe('13 giây')
    expect(formatDurationFromMs(12817 * 60)).not.toBe('13 giây')
  })
})
