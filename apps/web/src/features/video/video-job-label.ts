import type { VideoJob } from '@/types/api'

export function videoJobDisplayTitle(job: VideoJob): string {
  if (job.script?.title?.trim()) return job.script.title
  if (job.footage?.originalName?.trim()) return job.footage.originalName
  return 'Video chưa đặt tên'
}

export function videoJobIdeaTitle(job: VideoJob): string | null {
  return job.script?.idea?.title?.trim() || null
}

export function videoJobScriptTitle(job: VideoJob): string | null {
  return job.script?.title?.trim() || null
}