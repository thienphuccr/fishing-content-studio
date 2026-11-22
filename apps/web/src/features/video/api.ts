import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { ListQuery, Paginated, VideoJob } from '@/types/api'

export interface VideoJobQuery extends ListQuery {
  scriptId?: string
}

export async function listVideoJobs(query: VideoJobQuery) {
  const { data } = await apiClient.get<Paginated<VideoJob>>('/video-jobs', { params: compactParams(query) })
  return data
}

export async function getVideoJob(id: string) {
  const { data } = await apiClient.get<VideoJob>(`/video-jobs/${id}`)
  return data
}

export async function deleteVideoJob(id: string) {
  const { data } = await apiClient.delete<{ ok: true }>(`/video-jobs/${id}`)
  return data
}

export const DEFAULT_VIDEO_VOICE = 'vi-VN-HoaiMyNeural'

export async function createVideoJob(payload: {
  clip?: File
  footageId?: string
  overlayText?: string
  narration?: string
  voiceName?: string
}) {
  const body = new FormData()
  if (payload.clip) body.append('clip', payload.clip)
  if (payload.footageId) body.append('footageId', payload.footageId)
  if (payload.overlayText?.trim()) body.append('overlayText', payload.overlayText.trim())
  if (payload.narration?.trim()) body.append('narration', payload.narration.trim())
  body.append('voiceName', payload.voiceName?.trim() || DEFAULT_VIDEO_VOICE)
  const { data } = await apiClient.post<VideoJob>('/video-jobs', body, { timeout: 120_000 })
  return data
}

export async function fetchVideoOutputBlob(id: string) {
  const { data } = await apiClient.get<Blob>(`/video-jobs/${id}/output`, {
    responseType: 'blob',
    timeout: 120_000,
  })
  return data
}
