import type { VideoJobStatus } from '@/types/api'

const DELETABLE: ReadonlySet<VideoJobStatus> = new Set(['PREVIEW_READY', 'FAILED'])

export function videoJobCanDelete(status: VideoJobStatus): boolean {
  return DELETABLE.has(status)
}