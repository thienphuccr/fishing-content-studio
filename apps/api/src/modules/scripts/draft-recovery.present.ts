import type { DraftRecovery } from '@prisma/client'

export type DraftRecoveryDto = {
  id: string
  status: DraftRecovery['status']
  topic: string
  pillar: string | null
  category: string | null
  durationMode: string
  planJson: unknown
  pipelineVersion: number
  hasRawText: boolean
  workingJson: unknown | null
  failureStage: string
  failureErrorCode: string
  failureMessage: string
  ideaId: string | null
  targetScriptId: string | null
  targetScriptUpdatedAt: string | null
  appliedScriptId: string | null
  recoveredAt: string | null
  createdAt: string
  updatedAt: string
}

export function presentDraftRecovery(row: DraftRecovery): DraftRecoveryDto {
  return {
    id: row.id,
    status: row.status,
    topic: row.topic,
    pillar: row.pillar,
    category: row.category,
    durationMode: row.durationMode,
    planJson: row.planJson,
    pipelineVersion: row.pipelineVersion,
    hasRawText: Boolean(row.rawGeminiText && row.rawGeminiText.length > 0),
    workingJson: row.workingJson,
    failureStage: row.failureStage,
    failureErrorCode: row.failureErrorCode,
    failureMessage: row.failureMessage,
    ideaId: row.ideaId,
    targetScriptId: row.targetScriptId,
    targetScriptUpdatedAt: row.targetScriptUpdatedAt?.toISOString() ?? null,
    appliedScriptId: row.appliedScriptId,
    recoveredAt: row.recoveredAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}