/**
 * PostgreSQL concurrency — chỉ khi `DATABASE_URL_TEST` được set và khác `DATABASE_URL`.
 * Không migrate/reset; chỉ CRUD dữ liệu gắn email `@integration.test` + cleanup sau suite.
 */
import { ConflictException } from '@nestjs/common'
import bcrypt from 'bcryptjs'
import { DraftRecoveryStatus, PrismaClient } from '@prisma/client'
import { resolveDraftPlan } from '@fcs/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { DRAFT_RECOVERY_PIPELINE_VERSION } from '../src/modules/scripts/draft-recovery.constants'
import { DraftRecoveryService } from '../src/modules/scripts/draft-recovery.service'

const INTEGRATION_EMAIL_DOMAIN = 'integration.test'
const RUN_TAG = `fcs-recovery-pg-${Date.now()}`

function normalizeDatabaseUrl(url: string): string {
  return url.trim().replace(/\/$/, '')
}

function resolveIntegrationTestUrl(): string | null {
  const testUrl = process.env.DATABASE_URL_TEST?.trim()
  if (!testUrl) {
    return null
  }
  const mainUrl = process.env.DATABASE_URL?.trim()
  if (mainUrl && normalizeDatabaseUrl(mainUrl) === normalizeDatabaseUrl(testUrl)) {
    return null
  }
  return testUrl
}

const integrationDbUrl = resolveIntegrationTestUrl()
const describePg = integrationDbUrl ? describe : describe.skip

function createTestPrisma(): PrismaClient {
  return new PrismaClient({
    datasources: { db: { url: integrationDbUrl! } },
  })
}

async function seedPendingRecovery(
  prisma: PrismaClient,
  userId: string,
  suffix: string,
): Promise<string> {
  const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISHING_GEAR' })
  const fake = buildFakeDraft({
    topic: `pg-${suffix}`,
    pillar: 'FISHING_GEAR',
    targetDurationSec: 30,
    durationMode: 'manual',
  })
  const recovery = await prisma.draftRecovery.create({
    data: {
      userId,
      status: DraftRecoveryStatus.PENDING,
      topic: `pg-${suffix}`,
      durationMode: 'manual',
      planJson: plan,
      pipelineVersion: DRAFT_RECOVERY_PIPELINE_VERSION,
      workingJson: fake,
      rawGeminiText: JSON.stringify(fake),
      failureStage: 'integration',
      failureErrorCode: 'integration',
      failureMessage: `harness ${suffix}`,
    },
  })
  return recovery.id
}

describePg('DraftRecovery apply concurrency (PostgreSQL)', () => {
  let prisma: PrismaClient
  let service: DraftRecoveryService
  let userId = ''

  beforeAll(async () => {
    prisma = createTestPrisma()
    service = new DraftRecoveryService(prisma as never)

    const user = await prisma.user.create({
      data: {
        email: `${RUN_TAG}@${INTEGRATION_EMAIL_DOMAIN}`,
        passwordHash: await bcrypt.hash('integration-only', 8),
        displayName: 'Recovery PG integration',
      },
    })
    userId = user.id
  })

  afterAll(async () => {
    if (!prisma) return
    await prisma.draftRecovery.deleteMany({ where: { userId } })
    await prisma.script.deleteMany({ where: { userId } })
    if (userId) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined)
    }
    await prisma.$disconnect()
  })

  it('two parallel applies: one success, one conflict, single Script', async () => {
    const recoveryId = await seedPendingRecovery(prisma, userId, 'concurrent')
    const scriptsBefore = await prisma.script.count({ where: { userId } })

    const [first, second] = await Promise.allSettled([
      service.apply(userId, recoveryId, { confirm: true }),
      service.apply(userId, recoveryId, { confirm: true }),
    ])

    const fulfilled = [first, second].filter((o) => o.status === 'fulfilled')
    const rejected = [first, second].filter((o) => o.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException)

    const scriptsAfter = await prisma.script.count({ where: { userId } })
    expect(scriptsAfter).toBe(scriptsBefore + 1)

    const row = await prisma.draftRecovery.findUniqueOrThrow({ where: { id: recoveryId } })
    expect(row.status).toBe(DraftRecoveryStatus.RECOVERED)
    expect(row.appliedScriptId).toBeTruthy()
    const applied = (fulfilled[0] as PromiseFulfilledResult<{ id: string }>).value
    expect(row.appliedScriptId).toBe(applied.id)
    expect(await prisma.script.findFirst({ where: { id: applied.id, userId } })).not.toBeNull()
  })

  it('transaction rollback: forced persist failure leaves no orphan Script', async () => {
    const recoveryId = await seedPendingRecovery(prisma, userId, 'rollback')
    const scriptsBefore = await prisma.script.count({ where: { userId } })
    const prevFail = process.env.FAKE_LLM_FAIL
    process.env.FAKE_LLM_FAIL = 'persist'

    try {
      await expect(service.apply(userId, recoveryId, { confirm: true })).rejects.toThrow(
        'forced persist failure',
      )
    } finally {
      if (prevFail === undefined) {
        delete process.env.FAKE_LLM_FAIL
      } else {
        process.env.FAKE_LLM_FAIL = prevFail
      }
    }

    expect(await prisma.script.count({ where: { userId } })).toBe(scriptsBefore)

    const row = await prisma.draftRecovery.findUniqueOrThrow({ where: { id: recoveryId } })
    expect(row.status).toBe(DraftRecoveryStatus.PENDING)
    expect(row.appliedScriptId).toBeNull()
    expect(row.recoveredAt).toBeNull()
  })
})