import { queryKeys } from '@/lib/query-keys'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createVideoJob, deleteVideoJob, getVideoJob, listVideoJobs, type VideoJobQuery } from './api'
import { deleteFootage, listFootage, uploadFootage, type FootageQuery } from './footage-api'

const ACTIVE = new Set(['QUEUED', 'SYNTHESIZING', 'RENDERING'])

export function useVideoJobs(query: VideoJobQuery) {
  return useQuery({
    queryKey: queryKeys.videoJobs(query),
    queryFn: () => listVideoJobs(query),
    refetchInterval: (result) => (result.state.data?.data.some((job) => ACTIVE.has(job.status)) ? 2000 : false),
  })
}

export function useVideoJob(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.videoJob(id ?? ''),
    queryFn: () => getVideoJob(id!),
    enabled: Boolean(id),
    refetchInterval: (result) => (result.state.data && ACTIVE.has(result.state.data.status) ? 1500 : false),
  })
}

export function useFootage(query: FootageQuery) {
  return useQuery({
    queryKey: queryKeys.footage(query),
    queryFn: () => listFootage(query),
  })
}

export function useVideoJobMutations() {
  const client = useQueryClient()
  const invalidateJobsAndScripts = () => {
    void client.invalidateQueries({ queryKey: ['video-jobs'] })
    void client.invalidateQueries({ queryKey: ['scripts'] })
  }
  return {
    create: useMutation({
      mutationFn: createVideoJob,
      onSuccess: (job) => {
        invalidateJobsAndScripts()
        void client.invalidateQueries({ queryKey: ['footage'] })
        void client.invalidateQueries({ queryKey: queryKeys.videoJob(job.id) })
      },
    }),
    remove: useMutation({
      mutationFn: deleteVideoJob,
      onSuccess: (_data, id) => {
        invalidateJobsAndScripts()
        void client.removeQueries({ queryKey: queryKeys.videoJob(id) })
      },
    }),
  }
}

export function useFootageMutations() {
  const client = useQueryClient()
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['footage'] })
    void client.invalidateQueries({ queryKey: ['video-jobs'] })
    void client.invalidateQueries({ queryKey: ['scripts'] })
  }
  return {
    upload: useMutation({
      mutationFn: uploadFootage,
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: deleteFootage,
      onSuccess: invalidate,
    }),
  }
}
