import { queryKeys } from '@/lib/query-keys'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createPost, deletePost, listPosts, updatePost, type CalendarQuery, type PostPayload } from './api'

export function usePosts(query: CalendarQuery) {
  return useQuery({
    queryKey: queryKeys.calendar(query),
    queryFn: () => listPosts(query),
    placeholderData: keepPreviousData,
  })
}

export function usePostMutations() {
  const client = useQueryClient()
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['calendar'] })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard })
  }
  return {
    create: useMutation({ mutationFn: createPost, onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<PostPayload> }) => updatePost(id, payload),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: deletePost, onSuccess: invalidate }),
  }
}
