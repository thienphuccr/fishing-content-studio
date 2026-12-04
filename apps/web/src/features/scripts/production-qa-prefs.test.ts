import { describe, expect, it } from 'vitest'
import { isAutoImageQaAllowedForScript } from './production-qa-prefs'

describe('auto image qa eligibility', () => {
  it('skips lab 1-11', () => {
    expect(isAutoImageQaAllowedForScript({ status: 'APPROVED', title: 'Fishing Lab #11' })).toBe(false)
    expect(isAutoImageQaAllowedForScript({ status: 'APPROVED', title: 'Lab #12 topic' })).toBe(true)
  })

  it('skips draft', () => {
    expect(isAutoImageQaAllowedForScript({ status: 'DRAFT', title: 'Lab #12' })).toBe(false)
  })
})