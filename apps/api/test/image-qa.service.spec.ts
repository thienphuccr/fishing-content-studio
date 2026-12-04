/**
 * Image QA service — ownership / stale approval (mock Prisma, không gọi Gemini).
 */
import { BadRequestException } from '@nestjs/common'
import { IMAGE_QA_POLICY_VERSION } from '@fcs/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageQaService } from '../src/modules/image-qa/image-qa.service'

const userId = 'user-1'
const scriptId = 'script-1'
const runId = 'run-1'

function makeService(overrides?: {
  run?: Record<string, unknown>
  script?: Record<string, unknown>
}) {
  const run = {
    id: runId,
    userId,
    scriptId,
    assetKind: 'SCENE',
    sceneId: 'scene-1',
    imageAssetId: 'img-1',
    coverStoredName: '',
    assetContentHash: 'hash',
    lockVersion: 2,
    snapshotHash: 'snap-old',
    qaPolicyVersion: IMAGE_QA_POLICY_VERSION,
    modelId: 'gemini-mock',
    status: 'FAIL',
    findings: [],
    userApproval: 'PENDING',
    ...overrides?.run,
  }
  const script = {
    id: scriptId,
    title: 'T',
    introduction: '{"productionLockV1":{"version":2,"scenes":[]}}',
    tiktokCoverStoredName: '',
    scenes: [
      {
        id: 'scene-1',
        sceneOrder: 1,
        narration: 'n',
        screenText: 's',
        visualDescription: 'v',
        imagePromptEn: 'p',
        duration: 5,
        generatedImageAssetId: 'img-1',
        generatedImage: { id: 'ga', storedName: 'a.png', mimeType: 'image/png' },
      },
    ],
    idea: null,
    ...overrides?.script,
  }

  const prisma = {
    imageQaRun: {
      findFirst: vi.fn().mockResolvedValue(run),
      update: vi.fn().mockImplementation(async ({ data }) => ({ ...run, ...data })),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    imageQaFeedback: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
    },
    script: {
      findFirst: vi.fn().mockResolvedValue(script),
    },
  }

  const svc = new ImageQaService(prisma as never)
  return { svc, prisma, run, script }
}

describe('ImageQaService.setApproval', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects approval when run status is STALE', async () => {
    const { svc } = makeService({ run: { status: 'STALE' } })
    await expect(svc.setApproval(userId, scriptId, runId, 'APPROVED')).rejects.toBeInstanceOf(
      BadRequestException,
    )
  })

  it('requires override reason', async () => {
    const { svc } = makeService()
    await expect(svc.setApproval(userId, scriptId, runId, 'OVERRIDE_FAIL')).rejects.toBeInstanceOf(
      BadRequestException,
    )
  })
})