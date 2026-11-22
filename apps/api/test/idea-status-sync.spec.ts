import { describe, expect, it } from 'vitest'
import { IdeaStatus, ScriptStatus } from '@prisma/client'
import { backfillTargetIdeaStatus } from '../src/modules/ideas/idea-status-sync'

describe('idea status sync rules', () => {
  it('backfill leaves ARCHIVED and COMPLETED unchanged', () => {
    expect(backfillTargetIdeaStatus(IdeaStatus.ARCHIVED, 3, 1)).toBeNull()
    expect(backfillTargetIdeaStatus(IdeaStatus.COMPLETED, 2, 0)).toBeNull()
  })

  it('backfill no scripts leaves unchanged', () => {
    expect(backfillTargetIdeaStatus(IdeaStatus.BACKLOG, 0, 0)).toBeNull()
  })

  it('backfill published scripts suggests COMPLETED', () => {
    expect(backfillTargetIdeaStatus(IdeaStatus.BACKLOG, 2, 1)).toBe(IdeaStatus.COMPLETED)
    expect(backfillTargetIdeaStatus(IdeaStatus.IN_PRODUCTION, 2, 1)).toBe(IdeaStatus.COMPLETED)
  })

  it('backfill draft-only scripts suggests IN_PRODUCTION for backlog/selected', () => {
    expect(backfillTargetIdeaStatus(IdeaStatus.BACKLOG, 1, 0)).toBe(IdeaStatus.IN_PRODUCTION)
    expect(backfillTargetIdeaStatus(IdeaStatus.SELECTED, 1, 0)).toBe(IdeaStatus.IN_PRODUCTION)
    expect(backfillTargetIdeaStatus(IdeaStatus.IN_PRODUCTION, 1, 0)).toBeNull()
  })
})