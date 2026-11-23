import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { DraftRecoveryStatus } from '@prisma/client'
import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { DRAFT_RECOVERY_PIPELINE_VERSION } from '../src/modules/scripts/draft-recovery.constants'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

const lockPending = vi.fn()
const finalizeRecovery = vi.fn()
const lockScript = vi.fn()
const createInTx = vi.fn()
const replaceInTx = vi.fn()

vi.mock('../src/modules/scripts/draft-recovery-lock', () => ({
  lockPendingDraftRecoveryOrThrow: (...args: unknown[]) => lockPending(...args),
  lockScriptForUserOrThrow: (...args: unknown[]) => lockScript(...args),
  finalizeRecoveryRecovered: (...args: unknown[]) => finalizeRecovery(...args),
}))

vi.mock('../src/modules/scripts/script-ai-draft-persist', () => ({
  createScriptFromAiDraftInTx: (...args: unknown[]) => createInTx(...args),
  replaceScriptFromAiDraftInTx: (...args: unknown[]) => replaceInTx(...args),
}))

import { DraftRecoveryService } from '../src/modules/scripts/draft-recovery.service'

describe('DraftRecoveryService.apply atomicity', () => {
  const userId = 'user-a'
  const recoveryId = 'recovery-1'
  let prisma: {
    draftRecovery: { findFirst: ReturnType<typeof vi.fn> }
    $transaction: ReturnType<typeof vi.fn>
  }
  let service: DraftRecoveryService
  let tx: Record<string, unknown>

  const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISHING_GEAR' })
  const fake = buildFakeDraft({
    topic: 'gear',
    pillar: 'FISHING_GEAR',
    targetDurationSec: 30,
    durationMode: 'manual',
  })

  const pendingRow = {
    id: recoveryId,
    userId,
    ideaId: null,
    status: DraftRecoveryStatus.PENDING,
    planJson: plan,
    pipelineVersion: DRAFT_RECOVERY_PIPELINE_VERSION,
    durationMode: 'manual',
    workingJson: fake,
    rawGeminiText: JSON.stringify(fake),
    targetScriptId: null,
    targetScriptUpdatedAt: null,
    failureStage: 'x',
    failureErrorCode: 'y',
    failureMessage: 'z',
    pillar: null,
    category: null,
    topic: 't',
    appliedScriptId: null,
    recoveredAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    tx = {}
    prisma = {
      draftRecovery: { findFirst: vi.fn() },
      $transaction: vi.fn(async (fn: (t: unknown) => Promise<unknown>) => fn(tx)),
    }
    service = new DraftRecoveryService(prisma as never)
    lockPending.mockResolvedValue(pendingRow)
    finalizeRecovery.mockResolvedValue(undefined)
    createInTx.mockResolvedValue({ id: 'script-new' })
    replaceInTx.mockResolvedValue({ id: 'script-existing' })
  })

  it('apply lần đầu thành công — một transaction lock + create + finalize', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue(pendingRow)
    const script = await service.apply(userId, recoveryId, { confirm: true })
    expect(script.id).toBe('script-new')
    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(lockPending).toHaveBeenCalledWith(tx, recoveryId, userId)
    expect(createInTx).toHaveBeenCalledTimes(1)
    expect(finalizeRecovery).toHaveBeenCalledWith(tx, recoveryId, userId, 'script-new')
  })

  it('apply lần hai (đã RECOVERED) trả ConflictException', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue({
      ...pendingRow,
      status: DraftRecoveryStatus.RECOVERED,
    })
    await expect(service.apply(userId, recoveryId, { confirm: true })).rejects.toBeInstanceOf(ConflictException)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('cross-user nhận NotFound', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue(null)
    await expect(service.apply('other-user', recoveryId, { confirm: true })).rejects.toBeInstanceOf(NotFoundException)
  })

  it('lock thất bại (đồng thời) — ConflictException, không tạo Script', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue(pendingRow)
    lockPending.mockRejectedValue(new ConflictException('Recovery đã được áp dụng hoặc không còn chờ xử lý.'))
    await expect(service.apply(userId, recoveryId, { confirm: true })).rejects.toBeInstanceOf(ConflictException)
    expect(createInTx).not.toHaveBeenCalled()
    expect(finalizeRecovery).not.toHaveBeenCalled()
  })

  it('persist trong transaction throw — finalize không được gọi (rollback tx)', async () => {
    prisma.draftRecovery.findFirst.mockResolvedValue(pendingRow)
    createInTx.mockRejectedValue(new Error('db fail'))
    await expect(service.apply(userId, recoveryId, { confirm: true })).rejects.toThrow('db fail')
    expect(finalizeRecovery).not.toHaveBeenCalled()
  })

  it('targetScriptId conflict baseline trong transaction', async () => {
    const baseline = new Date('2026-01-01T00:00:00Z')
    const rowWithBaseline = { ...pendingRow, targetScriptUpdatedAt: baseline }
    prisma.draftRecovery.findFirst.mockResolvedValue(rowWithBaseline)
    lockPending.mockResolvedValue(rowWithBaseline)
    lockScript.mockResolvedValue({
      id: 's1',
      updatedAt: new Date('2026-02-01T00:00:00Z'),
    })
    await expect(
      service.apply(userId, recoveryId, { confirm: true, targetScriptId: 's1' }),
    ).rejects.toBeInstanceOf(ConflictException)
    expect(replaceInTx).not.toHaveBeenCalled()
    expect(finalizeRecovery).not.toHaveBeenCalled()
  })

  it('thiếu confirm throw BadRequest', async () => {
    await expect(
      service.apply(userId, recoveryId, { confirm: false } as unknown as { confirm: true }),
    ).rejects.toBeInstanceOf(BadRequestException)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})