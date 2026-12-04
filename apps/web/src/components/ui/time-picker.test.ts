import { describe, expect, it } from 'vitest'
import { normalizeTime24 } from './TimePicker'

describe('normalizeTime24', () => {
  it('accepts 24h HH:mm', () => {
    expect(normalizeTime24('18:30')).toBe('18:30')
    expect(normalizeTime24('0:5')).toBe('00:05')
    expect(normalizeTime24('23:59')).toBe('23:59')
  })

  it('rejects 12h and invalid ranges', () => {
    expect(normalizeTime24('')).toBeNull()
    expect(normalizeTime24('24:00')).toBeNull()
    expect(normalizeTime24('18:60')).toBeNull()
    expect(normalizeTime24('6:30 pm')).toBeNull()
  })
})