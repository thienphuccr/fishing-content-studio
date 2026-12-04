export type PublishingPlatformKey = 'TIKTOK' | 'FACEBOOK_REELS' | 'YOUTUBE_SHORTS'

export const PUBLISHING_PLATFORM_KEYS: PublishingPlatformKey[] = ['TIKTOK', 'FACEBOOK_REELS', 'YOUTUBE_SHORTS']

export const PUBLISHING_STUDIO_URL: Record<PublishingPlatformKey, string> = {
  TIKTOK: 'https://www.tiktok.com/tiktokstudio/upload?from=webapp',
  FACEBOOK_REELS: 'https://business.facebook.com/latest/home',
  YOUTUBE_SHORTS: 'https://studio.youtube.com/',
}

export type ContentPostPublishShape = {
  status: string
  scheduledAt?: Date | string | null
  publishedAt?: Date | string | null
  postUrl?: string | null
}

/** Nhãn trạng thái xuất bản thủ công (tiếng Việt). */
export function publishingStatusLabel(post: ContentPostPublishShape | null | undefined): string {
  if (!post) return 'Chưa đăng'
  if (post.status === 'PUBLISHED') return 'Đã đăng'
  if (post.status === 'FAILED') return 'Đăng thất bại'
  const hasSchedule = Boolean(post.scheduledAt)
  if (hasSchedule && post.status !== 'PUBLISHED') return 'Đã lên lịch'
  if (post.status === 'PLANNED' || post.status === 'APPROVED' || post.status === 'READY_FOR_REVIEW') {
    return 'Chưa đăng'
  }
  if (post.status === 'IN_PRODUCTION') return 'Đang sản xuất'
  if (post.status === 'CANCELLED') return 'Đã hủy'
  return 'Chưa đăng'
}

export function isValidHttpUrl(raw: string | null | undefined): boolean {
  const trimmed = (raw ?? '').trim()
  return trimmed.length > 0 && /^https?:\/\//i.test(trimmed)
}

export function formatPublishCopyBlock(input: {
  title?: string
  caption?: string
  hashtags?: string[]
}): string {
  const tags = (input.hashtags ?? []).map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ')
  return [input.title?.trim(), input.caption?.trim(), tags].filter(Boolean).join('\n\n')
}