import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { ContentPillar } from '@/lib/content-pillars'
import type { Idea, IdeaCategory, IdeaPriority, IdeaSource, IdeaStatus, ListQuery, Paginated } from '@/types/api'

export interface IdeaQuery extends ListQuery {
  category?: IdeaCategory
  pillar?: ContentPillar
  status?: IdeaStatus
  priority?: IdeaPriority
  source?: IdeaSource
}

export type IdeaPayload = {
  title: string
  description?: string
  category: IdeaCategory
  targetAudience?: string
  contentAngle?: string
  priority?: IdeaPriority
  status?: IdeaStatus
  source?: IdeaSource
  notes?: string
}

export async function listIdeas(query: IdeaQuery) {
  const { data } = await apiClient.get<Paginated<Idea>>('/ideas', { params: compactParams(query) })
  return data
}

export async function getIdea(id: string) {
  const { data } = await apiClient.get<Idea>(`/ideas/${id}`)
  return data
}

export async function createIdea(payload: IdeaPayload) {
  const { data } = await apiClient.post<Idea>('/ideas', payload)
  return data
}

export async function updateIdea(id: string, payload: Partial<IdeaPayload>) {
  const { data } = await apiClient.patch<Idea>(`/ideas/${id}`, payload)
  return data
}

export async function deleteIdea(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/ideas/${id}`)
  return data
}

export type IdeaSuggestion = {
  title: string
  hook: string
  contentAngle: string
  targetAudience: string
  appealReason: string
  pillar: string
  suggestedCategory: string
}

export type SuggestIdeasMeta = {
  requested: number
  returned: number
  shortfall: number
  message?: string
}

export type SuggestIdeasResult = {
  suggestions: IdeaSuggestion[]
  meta: SuggestIdeasMeta
}

export async function suggestIdeas(payload: { count: number; pillars?: string[] }) {
  const { data } = await apiClient.post<SuggestIdeasResult>('/ideas/suggest', payload, { timeout: 90_000 })
  return data
}

export async function createIdeaFromSuggestion(suggestion: IdeaSuggestion) {
  const { data } = await apiClient.post<Idea>('/ideas/from-suggestion', suggestion)
  return data
}
