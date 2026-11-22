import { BadRequestException } from '@nestjs/common'

export function normalizeTiktokUrl(raw?: string | null) {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new BadRequestException('Link TikTok phải bắt đầu bằng http:// hoặc https://')
  }
  if (trimmed.length > 2048) {
    throw new BadRequestException('Link TikTok quá dài.')
  }
  return trimmed
}

export function parsePublishedAt(iso?: string) {
  if (iso == null || iso === '') return new Date()
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException('Ngày giờ đăng không hợp lệ.')
  }
  return date
}

export type ScriptPublishInfo = {
  contentPostId: string | null
  publishedAt: string | null
  tiktokUrl: string | null
}