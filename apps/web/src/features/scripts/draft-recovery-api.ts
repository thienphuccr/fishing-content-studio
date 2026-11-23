import { apiClient } from '@/lib/api'
import type { Script } from '@/types/api'

export type DraftRecoveryRecord = {
  id: string
  status: 'PENDING' | 'RECOVERED' | 'DISCARDED'
  topic: string
  pillar: string | null
  durationMode: string
  planJson: unknown
  pipelineVersion: number
  hasRawText: boolean
  workingJson: unknown | null
  failureStage: string
  failureErrorCode: string
  failureMessage: string
  ideaId: string | null
  appliedScriptId: string | null
  createdAt: string
  updatedAt: string
}

export type DraftRecoveryDetail = DraftRecoveryRecord & {
  rawGeminiText?: string
}

export type DraftRecoveryValidateResult =
  | { ok: true; sceneCount: number; autoFixes: string[] }
  | { ok: false; stage: string; errorCode: string; message: string }

export async function listDraftRecoveries() {
  const { data } = await apiClient.get<DraftRecoveryRecord[]>('/draft-recoveries')
  return data
}

export async function getDraftRecovery(id: string) {
  const { data } = await apiClient.get<DraftRecoveryDetail>(`/draft-recoveries/${id}`)
  return data
}

export async function updateDraftRecovery(
  id: string,
  payload: { rawGeminiText?: string; workingJson?: Record<string, unknown> },
) {
  const { data } = await apiClient.patch<DraftRecoveryRecord>(`/draft-recoveries/${id}`, payload)
  return data
}

export async function validateDraftRecovery(id: string) {
  const { data } = await apiClient.post<DraftRecoveryValidateResult>(`/draft-recoveries/${id}/validate`)
  return data
}

export async function applyDraftRecovery(id: string, targetScriptId?: string) {
  const { data } = await apiClient.post<Script>(`/draft-recoveries/${id}/apply`, {
    confirm: true,
    ...(targetScriptId ? { targetScriptId } : {}),
  })
  return data
}

export async function discardDraftRecovery(id: string) {
  const { data } = await apiClient.post<DraftRecoveryRecord>(`/draft-recoveries/${id}/discard`)
  return data
}