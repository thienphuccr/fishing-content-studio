import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { ContentPost, ListQuery, Paginated, PostPlatform, PostStatus } from '@/types/api'

export interface CalendarQuery extends ListQuery {
  status?: PostStatus
  platform?: PostPlatform
  scriptId?: string
  from?: string
  to?: string
}

export type PostPayload = {
  title: string
  platform: PostPlatform
  scriptId?: string | null
  scheduledAt?: string | null
  publishedAt?: string | null
  status?: PostStatus
  externalPostId?: string | null
  caption?: string
  hashtags?: string[]
  postUrl?: string
  notes?: string
}

export async function listPosts(query: CalendarQuery) {
  const { data } = await apiClient.get<Paginated<ContentPost>>('/calendar', { params: compactParams(query) })
  return data
}

export async function getPost(id: string) {
  const { data } = await apiClient.get<ContentPost>(`/calendar/${id}`)
  return data
}

export async function createPost(payload: PostPayload) {
  const { data } = await apiClient.post<ContentPost>('/calendar', payload)
  return data
}

export async function updatePost(id: string, payload: Partial<PostPayload>) {
  const { data } = await apiClient.patch<ContentPost>(`/calendar/${id}`, payload)
  return data
}

export async function deletePost(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/calendar/${id}`)
  return data
}
