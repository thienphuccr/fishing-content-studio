import { queryKeys } from '@/lib/query-keys'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createAnalytics,
  deleteAnalytics,
  getAnalyticsSummary,
  listAnalytics,
  updateAnalytics,
  type AnalyticsFilterQuery,
  type AnalyticsPayload,
  type AnalyticsQuery,
} from './api'

export function useAnalytics(query: AnalyticsQuery) {
  return useQuery({
    queryKey: queryKeys.analytics(query),
    queryFn: () => listAnalytics(query),
    placeholderData: keepPreviousData,
  })
}

export function useAnalyticsSummary(query: AnalyticsFilterQuery) {
  return useQuery({
    queryKey: queryKeys.analyticsSummary(query),
    queryFn: () => getAnalyticsSummary(query),
    placeholderData: keepPreviousData,
  })
}

export function useAnalyticsMutations() {
  const client = useQueryClient()
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['analytics'] })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard })
  }
  return {
    create: useMutation({ mutationFn: createAnalytics, onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({
        id,
        payload,
      }: {
        id: string
        payload: Partial<Omit<AnalyticsPayload, 'contentPostId'>>
      }) => updateAnalytics(id, payload),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: deleteAnalytics, onSuccess: invalidate }),
  }
}
