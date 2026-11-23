import { ConflictException, NotFoundException } from '@nestjs/common'
import { DraftRecoveryStatus } from '@prisma/client'
import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { DraftRecoveryService } from '../src/modules/scripts/draft-recovery.service'
import { scrubRecoveryRawText } from '../src/modules/scripts/draft-recovery.scrub'
import { DRAFT_RECOVERY_PIPELINE_VERSION } from '../src/modules/scripts/draft-recovery.constants'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

describe('draft recovery', () => {
  it('scrubs API key patterns from raw text', () => {
    const raw = 'payload AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ extra'
    expect(scrubRecoveryRawText(raw)).not.toMatch(/AIzaSy/)
  })
})

describe('DraftRecoveryService', () => {
  const userA = 'user-a'
  const userB = 'user-b'
  let prisma: {
    draftRecovery: {
      findMany: ReturnType<typeof vi.fn>
      findFirst: ReturnType<typeof vi.fn>
      create: ReturnType<typeof vi.fn>
      update: ReturnType<typeof vi.fn>
    }
    $transaction: ReturnType<typeof vi.fn>
  }
  let service: DraftRecoveryService

  beforeEach(() => {
    prisma = {
      draftRecovery: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(),
    }
    service = new DraftRecoveryService(prisma as never)
  })

  it('rejects ownership for user B', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue(null)
    await expect(service.getOwned(userB, 'recovery-1')).rejects.toBeInstanceOf(NotFoundException)
    expect(prisma.draftRecovery.findFirst).toHaveBeenCalledWith({ where: { id: 'recovery-1', userId: userB } })
  })

  it('validate uses saved plan without calling LLM', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISH_DISCOVERY' })
    const fake = buildFakeDraft({ topic: 't', pillar: 'FISH_DISCOVERY', targetDurationSec: 30, durationMode: 'manual' })
    const row = {
      id: 'r1',
      userId: userA,
      status: DraftRecoveryStatus.PENDING,
      planJson: plan,
      pipelineVersion: DRAFT_RECOVERY_PIPELINE_VERSION,
      durationMode: 'manual',
      workingJson: fake,
      rawGeminiText: null,
    }
    const result = service.validateRow(row as never)
    expect(result.ok).toBe(true)
    expect(runDraftPipelineFromOptions(fake, { plan, durationMode: 'manual' }).draft.scenes.length).toBeGreaterThan(0)
  })

  it('discard does not touch scripts', async () => {
    const row = {
      id: 'r4',
      userId: userA,
      status: DraftRecoveryStatus.PENDING,
      topic: 't',
      pillar: null,
      category: null,
      durationMode: 'manual',
      planJson: {},
      pipelineVersion: DRAFT_RECOVERY_PIPELINE_VERSION,
      rawGeminiText: null,
      workingJson: null,
      failureStage: 'x',
      failureErrorCode: 'y',
      failureMessage: 'z',
      ideaId: null,
      targetScriptId: null,
      targetScriptUpdatedAt: null,
      appliedScriptId: null,
      recoveredAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    prisma.draftRecovery.findFirst.mockResolvedValue(row)
    prisma.draftRecovery.update.mockResolvedValue({ ...row, status: DraftRecoveryStatus.DISCARDED })
    await service.discard(userA, 'r4')
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('requirePending throws Conflict when already RECOVERED', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue({
      id: 'r5',
      userId: userA,
      status: DraftRecoveryStatus.RECOVERED,
    })
    await expect(service.apply(userA, 'r5', { confirm: true })).rejects.toBeInstanceOf(ConflictException)
  })
})