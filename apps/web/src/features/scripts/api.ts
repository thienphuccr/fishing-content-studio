import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { ProductionPackResponse } from '@fcs/shared'
import type { VideoTransitionPresetChoice } from './video-transition-preset-labels'
import type {
  ListQuery,
  Paginated,
  PostPlatform,
  PostStatus,
  Script,
  ScriptProductionMode,
  ScriptScene,
  ScriptStatus,
  VideoJob,
} from '@/types/api'

export interface ScriptQuery extends ListQuery {
  status?: ScriptStatus
  ideaId?: string
  publishPlatform?: PostPlatform
  publishPostStatus?: PostStatus
}

export type ScriptPayload = {
  title: string
  ideaId?: string | null
  hook?: string
  introduction?: string
  introductionBody?: string
  mainContent?: string
  conclusion?: string
  caption?: string
  hashtags?: string[]
  estimatedDuration?: number
  voiceStyle?: string
  status?: ScriptStatus
  productionMode?: ScriptProductionMode
  sourceFootageId?: string | null
}

export type ScenePayload = {
  sceneOrder?: number
  duration?: number
  narration?: string
  visualDescription?: string
  screenText?: string
  transition?: string
  footageAssetId?: string | null
  generatedImageAssetId?: string | null
  renderMediaKind?: import('@/types/api').SceneRenderMediaKind
  keepFootageAudio?: boolean
  footageAudioVolumePercent?: number
}

export async function listScripts(query: ScriptQuery) {
  const { data } = await apiClient.get<Paginated<Script>>('/scripts', { params: compactParams(query) })
  return data
}

export async function getScript(id: string) {
  const { data } = await apiClient.get<Script>(`/scripts/${id}`)
  return data
}

export async function getProductionPack(scriptId: string) {
  const { data } = await apiClient.get<ProductionPackResponse>(`/scripts/${scriptId}/production-pack`)
  return data
}

export async function ensureProductionLock(scriptId: string) {
  const { data } = await apiClient.post<{
    action: string
    reason?: string
    lockVersion?: number
    blockers?: number
    message?: string
  }>(`/scripts/${scriptId}/production-lock/ensure`)
  return data
}

export type ImageQaSummary = {
  lockVersion: number | null
  snapshotHash: string | null
  qaPolicyVersion: string
  modelId: string
  ready: boolean
  blockCode?: string | null
  blockMessage?: string | null
  summary: {
    total: number
    pass: number
    review: number
    fail: number
    unchecked: number
    stale: number
    error: number
  }
  metrics?: {
    assetsFirstPassChecked: number
    firstPassPassRate: number | null
    assetsNeedingFix: number
    totalCorrectionRuns: number
    avgCorrectionsPerCheckedAsset: number | null
    topErrorCategories: Array<{ category: string; count: number }>
    confirmedFalsePositives: number
  }
  learnedRuleCount?: number
  cover: { status: string; view: Record<string, unknown> | null } | null
  scenes: Array<{
    sceneId: string
    sceneOrder: number
    hasImage: boolean
    status: string
    view: Record<string, unknown> | null
  }>
}

export async function getImageQaSummary(scriptId: string) {
  const { data } = await apiClient.get<ImageQaSummary>(`/scripts/${scriptId}/image-qa`)
  return data
}

export async function runImageQaCover(scriptId: string, force = false) {
  const { data } = await apiClient.post(`/scripts/${scriptId}/image-qa/cover`, { force })
  return data
}

export async function runImageQaScene(scriptId: string, sceneId: string, force = false) {
  const { data } = await apiClient.post(`/scripts/${scriptId}/image-qa/scenes/${sceneId}`, { force })
  return data
}

export async function runImageQaBatch(scriptId: string, force = false, onlyMissing = false) {
  const { data } = await apiClient.post(`/scripts/${scriptId}/image-qa/batch`, { force, onlyMissing })
  return data
}

export async function approvePassingImageQa(scriptId: string) {
  const { data } = await apiClient.post(`/scripts/${scriptId}/image-qa/approve-passing`)
  return data
}

export async function setImageQaApproval(
  scriptId: string,
  runId: string,
  approval: 'APPROVED' | 'NEEDS_FIX' | 'OVERRIDE_FAIL' | 'PENDING',
  overrideReason?: string,
) {
  const { data } = await apiClient.post(`/scripts/${scriptId}/image-qa/runs/${runId}/approval`, {
    approval,
    overrideReason,
  })
  return data
}

export async function recordImageQaFeedback(
  scriptId: string,
  runId: string,
  kind: 'CONFIRMED_ERROR' | 'FALSE_POSITIVE' | 'FIXED_OK',
  findingIndex?: number,
) {
  const { data } = await apiClient.post(`/scripts/${scriptId}/image-qa/runs/${runId}/feedback`, {
    kind,
    findingIndex,
  })
  return data
}

export async function createScript(payload: ScriptPayload) {
  const { data } = await apiClient.post<Script>('/scripts', payload)
  return data
}

export type GenerateDraftPayload = {
  ideaId?: string
  topic?: string
  targetDurationSec?: number
  maxScenes?: number
  visualStyle?: string
}

export async function generateScriptDraft(payload: GenerateDraftPayload) {
  const { data } = await apiClient.post<Script>('/scripts/generate-draft', payload, { timeout: 90_000 })
  return data
}

export async function updateScript(id: string, payload: Partial<ScriptPayload>) {
  const { data } = await apiClient.patch<Script>(`/scripts/${id}`, payload)
  return data
}

export type RegenerateTikTokCaptionResponse = {
  caption: string
  hashtags: string[]
  meta: { source: 'gemini' | 'fallback'; warning: string | null }
}

export async function regenerateScriptTikTokCaption(scriptId: string) {
  const { data } = await apiClient.post<RegenerateTikTokCaptionResponse>(
    `/scripts/${scriptId}/regenerate-tiktok-caption`,
    {},
    { timeout: 90_000 },
  )
  return data
}

export type MarkScriptPublishedPayload = {
  confirm: true
  publishedAt?: string
  tiktokUrl?: string
}

export async function markScriptPublished(scriptId: string, payload: MarkScriptPublishedPayload) {
  const { data } = await apiClient.post<Script>(`/scripts/${scriptId}/mark-published`, payload)
  return data
}

export async function uploadScriptTikTokCover(scriptId: string, file: File) {
  const form = new FormData()
  form.append('image', file)
  const { data } = await apiClient.post<{ tiktokCover: NonNullable<Script['tiktokCover']> }>(
    `/scripts/${scriptId}/tiktok-cover`,
    form,
    { timeout: 120_000 },
  )
  return data
}

export async function deleteScriptTikTokCover(scriptId: string) {
  const { data } = await apiClient.delete<{ ok: true; tiktokCover: null }>(`/scripts/${scriptId}/tiktok-cover`, {
    data: { confirm: true },
  })
  return data
}

export async function fetchScriptTikTokCoverMeta(scriptId: string) {
  const { data } = await apiClient.get<{ tiktokCover: Script['tiktokCover'] }>(
    `/scripts/${scriptId}/tiktok-cover`,
  )
  return data.tiktokCover
}

export async function fetchScriptTikTokCoverBlob(scriptId: string, cacheVersion?: string | null) {
  const query =
    cacheVersion != null && cacheVersion !== ''
      ? `?v=${encodeURIComponent(cacheVersion)}`
      : ''
  const { data } = await apiClient.get<Blob>(`/scripts/${scriptId}/tiktok-cover/file${query}`, {
    responseType: 'blob',
    timeout: 60_000,
    headers: { 'Cache-Control': 'no-cache' },
  })
  return data
}

export async function downloadScriptTikTokCover(
  scriptId: string,
  filename: string,
  cacheVersion?: string | null,
) {
  const blob = await fetchScriptTikTokCoverBlob(scriptId, cacheVersion)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export async function deleteScript(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/scripts/${id}`)
  return data
}

export async function createScene(scriptId: string, payload: ScenePayload) {
  const { data } = await apiClient.post<ScriptScene>(`/scripts/${scriptId}/scenes`, payload)
  return data
}

export async function updateScene(scriptId: string, sceneId: string, payload: ScenePayload) {
  const { data } = await apiClient.patch<ScriptScene>(`/scripts/${scriptId}/scenes/${sceneId}`, payload)
  return data
}

export async function deleteScene(scriptId: string, sceneId: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/scripts/${scriptId}/scenes/${sceneId}`)
  return data
}

export async function reorderScenes(scriptId: string, sceneIds: string[]) {
  const { data } = await apiClient.post<ScriptScene[]>(`/scripts/${scriptId}/scenes/reorder`, { sceneIds })
  return data
}

export async function listScriptGeneratedImages(scriptId: string) {
  const { data } = await apiClient.get<import('@/types/api').SceneGeneratedImage[]>(
    `/scripts/${scriptId}/generated-images`,
  )
  return data
}

export async function listSceneGeneratedImages(scriptId: string, sceneId: string) {
  const { data } = await apiClient.get<import('@/types/api').SceneGeneratedImage[]>(
    `/scripts/${scriptId}/scenes/${sceneId}/generated-images`,
  )
  return data
}

export async function deleteSceneGeneratedImage(scriptId: string, sceneId: string, imageId: string) {
  const { data } = await apiClient.delete<{ ok: true }>(
    `/scripts/${scriptId}/scenes/${sceneId}/generated-images/${imageId}`,
  )
  return data
}

export type SceneImageProviderChoice = 'gemini' | 'cloudflare'

/** Flux/Gemini = API Studio; Adobe = thủ công trên firefly.adobe.com (không gọi generate-image). */
export type SceneImageWorkflowChoice = SceneImageProviderChoice | 'adobe'

export type ImageGenerationConfig = {
  defaultProvider: SceneImageProviderChoice | 'fake'
  envImageProvider: string
  gemini: { available: boolean; model: string | null; recommendedModel?: string; api?: string }
  cloudflare: { available: boolean; model: string }
  fake: { available: boolean }
}

/** Dropdown mặc định: Flux khi có Cloudflare, không phụ thuộc defaultProvider API (tránh process API cũ). */
export function preferredSceneImageProvider(cfg: ImageGenerationConfig): SceneImageProviderChoice {
  if (cfg.cloudflare.available) return 'cloudflare'
  if (cfg.gemini.available) return 'gemini'
  return 'cloudflare'
}

export async function fetchImageGenerationConfig() {
  const { data } = await apiClient.get<ImageGenerationConfig>('/config/image-generation')
  return data
}

export async function generateSceneImage(
  scriptId: string,
  sceneId: string,
  provider?: SceneImageProviderChoice,
) {
  const { data } = await apiClient.post<ScriptScene>(
    `/scripts/${scriptId}/scenes/${sceneId}/generate-image`,
    provider ? { provider } : {},
    { timeout: 120_000 },
  )
  return data
}

export async function uploadSceneFootage(scriptId: string, sceneId: string, file: File) {
  const form = new FormData()
  form.append('clip', file)
  const { data } = await apiClient.post<import('@/types/api').ScriptScene>(
    `/scripts/${scriptId}/scenes/${sceneId}/upload-footage`,
    form,
    { timeout: 180_000 },
  )
  return data
}

export async function uploadSceneImage(scriptId: string, sceneId: string, file: File) {
  const form = new FormData()
  form.append('image', file)
  const { data } = await apiClient.post<ScriptScene>(
    `/scripts/${scriptId}/scenes/${sceneId}/upload-image`,
    form,
    { timeout: 120_000 },
  )
  return data
}

export {
  VIDEO_TRANSITION_PRESET_OPTIONS,
  videoTransitionPresetLabel,
  type VideoTransitionPresetChoice,
} from './video-transition-preset-labels'

export async function renderScriptVideo(
  scriptId: string,
  options?: { showSubtitles?: boolean; transitionPreset?: VideoTransitionPresetChoice },
) {
  const { data } = await apiClient.post<VideoJob>(
    `/scripts/${scriptId}/render-video`,
    {
      showSubtitles: options?.showSubtitles === true,
      ...(options?.transitionPreset ? { transitionPreset: options.transitionPreset } : {}),
    },
    { timeout: 60_000 },
  )
  return data
}

export async function fetchGeneratedImageBlob(id: string) {
  const { data } = await apiClient.get<Blob>(`/generated-images/${id}/file`, {
    responseType: 'blob',
    timeout: 60_000,
  })
  return data
}
