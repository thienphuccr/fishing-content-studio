import { queryKeys } from '@/lib/query-keys'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createIdea, deleteIdea, getIdea, listIdeas, updateIdea, type IdeaPayload, type IdeaQuery } from './api'

export function useIdeas(query: IdeaQuery) {
  return useQuery({
    queryKey: queryKeys.ideas(query),
    queryFn: () => listIdeas(query),
  })
}

export function useIdea(id: string | null) {
  return useQuery({
    queryKey: queryKeys.idea(id ?? ''),
    queryFn: () => getIdea(id!),
    enabled: Boolean(id),
  })
}

export function useIdeaMutations() {
  const client = useQueryClient()
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['ideas'] })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard })
  }
  const create = useMutation({
    mutationFn: createIdea,
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<IdeaPayload> }) => updateIdea(id, payload),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: deleteIdea,
    onSuccess: invalidate,
  })
  return { create, update, remove }
}
