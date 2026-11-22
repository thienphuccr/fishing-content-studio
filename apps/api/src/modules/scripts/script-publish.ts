import { BadRequestException } from '@nestjs/common'
import { PostStatus, ScriptStatus } from '@prisma/client'
import type { PrismaService } from '../../database/prisma.service'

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

const emptyPublishInfo = (): ScriptPublishInfo => ({
  contentPostId: null,
  publishedAt: null,
  tiktokUrl: null,
})

function mapPostToPublishInfo(post: {
  id: string
  publishedAt: Date | null
  postUrl: string
}): ScriptPublishInfo {
  return {
    contentPostId: post.id,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    tiktokUrl: post.postUrl ? post.postUrl : null,
  }
}

export async function attachScriptPublishInfo<T extends { id: string; status: ScriptStatus }>(
  prisma: PrismaService,
  userId: string,
  rows: T[],
): Promise<(T & { publishInfo: ScriptPublishInfo | null })[]> {
  if (rows.length === 0) return []
  const publishedIds = rows.filter((row) => row.status === ScriptStatus.PUBLISHED).map((row) => row.id)
  if (publishedIds.length === 0) {
    return rows.map((row) => ({ ...row, publishInfo: null }))
  }
  const posts = await prisma.contentPost.findMany({
    where: {
      userId,
      scriptId: { in: publishedIds },
      platform: 'TIKTOK',
      status: PostStatus.PUBLISHED,
    },
    select: { id: true, scriptId: true, publishedAt: true, postUrl: true },
    orderBy: { updatedAt: 'desc' },
  })
  const byScript = new Map<string, (typeof posts)[number]>()
  for (const post of posts) {
    if (post.scriptId && !byScript.has(post.scriptId)) byScript.set(post.scriptId, post)
  }
  return rows.map((row) => {
    if (row.status !== ScriptStatus.PUBLISHED) {
      return { ...row, publishInfo: null }
    }
    const linked = byScript.get(row.id)
    return {
      ...row,
      publishInfo: linked ? mapPostToPublishInfo(linked) : emptyPublishInfo(),
    }
  })
}

export function countPublishedScriptsByIdea(
  scripts: { ideaId: string | null; status: ScriptStatus }[],
): Map<string, { scriptCount: number; publishedScriptCount: number }> {
  const tallies = new Map<string, { scriptCount: number; publishedScriptCount: number }>()
  for (const script of scripts) {
    if (!script.ideaId) continue
    const bucket = tallies.get(script.ideaId) ?? { scriptCount: 0, publishedScriptCount: 0 }
    bucket.scriptCount += 1
    if (script.status === ScriptStatus.PUBLISHED) bucket.publishedScriptCount += 1
    tallies.set(script.ideaId, bucket)
  }
  return tallies
}