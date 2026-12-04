import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { AnalyticsSummary, ListQuery, Paginated, PostAnalytics, PostPlatform } from '@/types/api'

export interface AnalyticsFilterQuery {
  search?: string
  from?: string
  to?: string
  contentPostId?: string
  platform?: PostPlatform
}

export interface AnalyticsQuery extends ListQuery, AnalyticsFilterQuery {}

export type AnalyticsMetricValue = number | null

export type AnalyticsPayload = {
  contentPostId: string
  recordedAt?: string
  views?: AnalyticsMetricValue
  likes?: AnalyticsMetricValue
  comments?: AnalyticsMetricValue
  shares?: AnalyticsMetricValue
  saves?: AnalyticsMetricValue
  clicks?: AnalyticsMetricValue
  orders?: AnalyticsMetricValue
  revenue?: AnalyticsMetricValue
  notes?: string
}

export function analyticsDateParams(from: string, to: string) {
  return {
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
  }
}

export async function listAnalytics(query: AnalyticsQuery) {
  const { data } = await apiClient.get<Paginated<PostAnalytics>>('/analytics', { params: compactParams(query) })
  return data
}

export async function getAnalyticsSummary(query: AnalyticsFilterQuery) {
  const { data } = await apiClient.get<AnalyticsSummary>('/analytics/summary', { params: compactParams(query) })
  return data
}

export async function createAnalytics(payload: AnalyticsPayload) {
  const { data } = await apiClient.post<PostAnalytics>('/analytics', payload)
  return data
}

export async function updateAnalytics(id: string, payload: Partial<Omit<AnalyticsPayload, 'contentPostId'>>) {
  const { data } = await apiClient.patch<PostAnalytics>(`/analytics/${id}`, payload)
  return data
}

export async function deleteAnalytics(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/analytics/${id}`)
  return data
}
