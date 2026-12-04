import { describe, expect, it } from 'vitest'
import { draftScriptQualityGuardV1Guidance } from './script-quality-guard-v1'

describe('script-quality-guard-v1', () => {
  it('includes guard sections and does not claim verified science', () => {
    const g = draftScriptQualityGuardV1Guidance()
    expect(g).toContain('Script Quality Guard V1')
    expect(g).toContain('cutaway')
    expect(g).toMatch(/kiểm chứng\/xác minh/)
    expect(g).not.toMatch(/đã được xác minh khoa học 100%/i)
    expect(g).toMatch(/sức căng bề mặt/)
    expect(g).toMatch(/chiều tăng\/giảm/)
  })
})