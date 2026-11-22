import { resolveVideoDisplayTitle } from '@fcs/shared'
import type { VideoJob } from '@/types/api'

export function videoJobDisplayTitle(job: VideoJob): string {
  return resolveVideoDisplayTitle({
    jobVideoTitle: job.videoTitle,
    ideaTitle: job.script?.idea?.title,
    scriptTitle: job.script?.title,
    footageName: job.footage?.originalName,
  })
}

export function videoJobIdeaTitle(job: VideoJob): string | null {
  return job.script?.idea?.title?.trim() || null
}

export function videoJobScriptTitle(job: VideoJob): string | null {
  return job.script?.title?.trim() || null
}