import { ScriptStatus } from '@prisma/client'
import { describe, expect, it } from 'vitest'
import { pickTiktokUrlForIdea } from '../src/modules/scripts/script-publish'

describe('pickTiktokUrlForIdea', () => {
  const urlByScript = new Map([
    ['s1', 'https://www.tiktok.com/@a/video/1'],
    ['s2', 'https://www.tiktok.com/@a/video/2'],
  ])
  const scripts = [
    {
      id: 's1',
      ideaId: 'idea-1',
      status: ScriptStatus.PUBLISHED,
      updatedAt: new Date('2026-01-02'),
    },
    {
      id: 's2',
      ideaId: 'idea-1',
      status: ScriptStatus.PUBLISHED,
      updatedAt: new Date('2026-01-03'),
    },
  ]

  it('prefers linked script when single script idea', () => {
    expect(pickTiktokUrlForIdea('idea-1', 's1', scripts, urlByScript)).toBe(
      'https://www.tiktok.com/@a/video/1',
    )
  })

  it('falls back to newest published script with url', () => {
    expect(pickTiktokUrlForIdea('idea-1', null, scripts, urlByScript)).toBe(
      'https://www.tiktok.com/@a/video/2',
    )
  })
})