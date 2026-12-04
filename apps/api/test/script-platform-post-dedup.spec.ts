import { ConflictException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import { assertSingleScriptPlatformPost } from '../src/modules/scripts/script-publish'

describe('ContentPost dedup guard (userId+scriptId+platform)', () => {
  it('returns the only row', () => {
    const row = {
      id: 'a',
      scriptId: 's1',
      platform: 'TIKTOK' as const,
      status: 'PLANNED' as const,
      publishedAt: null,
      postUrl: '',
      scheduledAt: null,
      updatedAt: new Date(),
    }
    expect(assertSingleScriptPlatformPost([row], 'TIKTOK', 's1')).toBe(row)
  })

  it('throws Conflict when duplicate platform posts exist', () => {
    const mk = (id: string) => ({
      id,
      scriptId: 's1',
      platform: 'TIKTOK' as const,
      status: 'PLANNED' as const,
      publishedAt: null,
      postUrl: '',
      scheduledAt: null,
      updatedAt: new Date(),
    })
    expect(() => assertSingleScriptPlatformPost([mk('1'), mk('2')], 'TIKTOK', 's1')).toThrow(ConflictException)
  })
})