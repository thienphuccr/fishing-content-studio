/** Paths and labels for Script ↔ VideoJob linking. */
export function scriptVideoStatusLabel(videoCount: number): string {
  if (videoCount <= 0) return 'Chưa có video'
  if (videoCount === 1) return 'Đã có 1 video'
  return `Đã có ${videoCount} video`
}

export function scriptVideoViewPath(script: {
  id: string
  videoCount: number
  linkedVideoId?: string | null
}): string | null {
  const videoCount = script.videoCount
  if (videoCount <= 0) return null
  if (videoCount === 1 && script.linkedVideoId) {
    return `/video/${script.linkedVideoId}`
  }
  if (videoCount > 1) {
    return `/video?scriptId=${encodeURIComponent(script.id)}`
  }
  return null
}