import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { FootageAsset, ListQuery, Paginated } from '@/types/api'

export interface FootageQuery extends ListQuery {}

export async function listFootage(query: FootageQuery) {
  const { data } = await apiClient.get<Paginated<FootageAsset>>('/footage', { params: compactParams(query) })
  return data
}

export async function getFootage(id: string) {
  const { data } = await apiClient.get<FootageAsset>(`/footage/${id}`)
  return data
}

export async function uploadFootage(clip: File) {
  const body = new FormData()
  body.append('clip', clip)
  const { data } = await apiClient.post<FootageAsset>('/footage', body, { timeout: 120_000 })
  return data
}

export async function deleteFootage(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/footage/${id}`)
  return data
}

export async function fetchFootageFileBlob(id: string) {
  const { data } = await apiClient.get<Blob>(`/footage/${id}/file`, { responseType: 'blob' })
  return data
}
