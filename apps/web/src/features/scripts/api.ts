import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type {
  ListQuery,
  Paginated,
  Script,
  ScriptProductionMode,
  ScriptScene,
  ScriptStatus,
  VideoJob,
} from '@/types/api'

export interface ScriptQuery extends ListQuery {
  status?: ScriptStatus
  ideaId?: string
}

export type ScriptPayload = {
  title: string
  ideaId?: string | null
  hook?: string
  introduction?: string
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
}

export async function listScripts(query: ScriptQuery) {
  const { data } = await apiClient.get<Paginated<Script>>('/scripts', { params: compactParams(query) })
  return data
}

export async function getScript(id: string) {
  const { data } = await apiClient.get<Script>(`/scripts/${id}`)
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

export type VideoTransitionPresetChoice =
  | 'none'
  | 'gentle'
  | 'dynamic'
  | 'light_rotate'
  | 'random'

export const VIDEO_TRANSITION_PRESET_OPTIONS: Array<{
  value: VideoTransitionPresetChoice
  label: string
}> = [
  { value: 'none', label: 'Không hiệu ứng' },
  { value: 'gentle', label: 'Nhẹ nhàng (mặc định)' },
  { value: 'dynamic', label: 'Năng động' },
  { value: 'light_rotate', label: 'Xoay nhẹ' },
  { value: 'random', label: 'Ngẫu nhiên' },
]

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
