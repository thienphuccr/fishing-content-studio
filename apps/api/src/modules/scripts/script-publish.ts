import { BadRequestException, ConflictException } from '@nestjs/common'
import { PostPlatform, PostStatus, ScriptStatus } from '@prisma/client'
import { publishingStatusLabel } from '@fcs/shared'
import type { PrismaService } from '../../database/prisma.service'

export type ScriptPlatformPublishSummary = {
  platform: PostPlatform
  status: PostStatus
  statusLabel: string
  postUrl: string | null
  contentPostId: string | null
  publishedAt: string | null
  scheduledAt: string | null
}

export function normalizePublishPostUrl(raw?: string | null) {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new BadRequestException('Link bài đăng phải bắt đầu bằng http:// hoặc https://')
  }
  if (trimmed.length > 2048) {
    throw new BadRequestException('Link bài đăng quá dài.')
  }
  return trimmed
}

/** @deprecated dùng normalizePublishPostUrl */
export function normalizeTiktokUrl(raw?: string | null) {
  return normalizePublishPostUrl(raw)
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

type PlatformPostLookup = {
  id: string
  scriptId: string | null
  platform: PostPlatform
  title: string
  caption: string
  hashtags: string[]
  status: PostStatus
  publishedAt: Date | null
  postUrl: string
  scheduledAt: Date | null
  externalPostId: string | null
  notes: string
  updatedAt: Date
}

export async function findScriptPlatformPosts(
  prisma: Pick<PrismaService, 'contentPost'>,
  userId: string,
  scriptId: string,
  platform: PostPlatform,
): Promise<PlatformPostLookup[]> {
  return prisma.contentPost.findMany({
    where: { userId, scriptId, platform },
    select: {
      id: true,
      scriptId: true,
      platform: true,
      title: true,
      caption: true,
      hashtags: true,
      status: true,
      publishedAt: true,
      postUrl: true,
      scheduledAt: true,
      externalPostId: true,
      notes: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: 'desc' },
  })
}

/** Báo lỗi nếu >1 ContentPost cùng script+nền tảng — không tự xóa. */
export function assertSingleScriptPlatformPost(
  rows: PlatformPostLookup[],
  platform: PostPlatform,
  scriptId: string,
) {
  if (rows.length <= 1) return rows[0] ?? null
  throw new ConflictException(
    `Phát hiện ${rows.length} bản ghi ${platform} cho kịch bản ${scriptId}. Gộp thủ công trước khi lưu. IDs: ${rows.map((r) => r.id).join(', ')}`,
  )
}

export async function attachScriptPublishInfo<T extends { id: string; status: ScriptStatus }>(
  prisma: PrismaService,
  userId: string,
  rows: T[],
): Promise<(T & { publishInfo: ScriptPublishInfo | null })[]> {
  if (rows.length === 0) return []
  const scriptIds = rows.map((row) => row.id)
  const posts = await prisma.contentPost.findMany({
    where: {
      userId,
      scriptId: { in: scriptIds },
      platform: 'TIKTOK',
    },
    select: { id: true, scriptId: true, publishedAt: true, postUrl: true, status: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
  })
  const byScript = new Map<string, (typeof posts)[number]>()
  for (const post of posts) {
    if (!post.scriptId) continue
    const prev = byScript.get(post.scriptId)
    if (!prev || post.updatedAt > prev.updatedAt) byScript.set(post.scriptId, post)
  }
  return rows.map((row) => {
    const linked = byScript.get(row.id)
    if (!linked) {
      return { ...row, publishInfo: row.status === ScriptStatus.PUBLISHED ? emptyPublishInfo() : null }
    }
    const show =
      linked.status === PostStatus.PUBLISHED ||
      row.status === ScriptStatus.PUBLISHED ||
      Boolean(linked.publishedAt) ||
      isValidPublishPostUrl(linked.postUrl)
    if (!show) return { ...row, publishInfo: null }
    return { ...row, publishInfo: mapPostToPublishInfo(linked) }
  })
}

export function isValidPublishPostUrl(raw: string | null | undefined): boolean {
  const trimmed = (raw ?? '').trim()
  return trimmed.length > 0 && /^https?:\/\//i.test(trimmed)
}

export async function mapTiktokUrlsByScriptId(
  prisma: PrismaService,
  userId: string,
  scriptIds: string[],
): Promise<Map<string, string>> {
  if (scriptIds.length === 0) return new Map()
  const posts = await prisma.contentPost.findMany({
    where: {
      userId,
      scriptId: { in: scriptIds },
      platform: 'TIKTOK',
      status: PostStatus.PUBLISHED,
    },
    select: { scriptId: true, postUrl: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
  })
  const byScript = new Map<string, string>()
  for (const post of posts) {
    if (!post.scriptId || !isValidPublishPostUrl(post.postUrl)) continue
    if (!byScript.has(post.scriptId)) byScript.set(post.scriptId, post.postUrl.trim())
  }
  return byScript
}

export function pickTiktokUrlForIdea(
  ideaId: string,
  linkedScriptId: string | null,
  scripts: { id: string; ideaId: string | null; status: ScriptStatus; updatedAt: Date }[],
  urlByScript: Map<string, string>,
): string | null {
  if (linkedScriptId) {
    const linked = urlByScript.get(linkedScriptId)
    if (linked) return linked
  }
  const published = scripts
    .filter((s) => s.ideaId === ideaId && s.status === ScriptStatus.PUBLISHED)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  for (const script of published) {
    const url = urlByScript.get(script.id)
    if (url) return url
  }
  return null
}

export async function attachIdeaPlatformPublishing(
  prisma: PrismaService,
  userId: string,
  scriptsByIdea: Map<string, string[]>,
): Promise<Map<string, ScriptPlatformPublishSummary[]>> {
  const scriptIds = [...new Set([...scriptsByIdea.values()].flat())]
  const result = new Map<string, ScriptPlatformPublishSummary[]>()
  if (scriptIds.length === 0) return result
  const summaries = await attachScriptPlatformSummaries(
    prisma,
    userId,
    scriptIds.map((id) => ({ id })),
  )
  const byScriptId = new Map(summaries.map((row) => [row.id, row.platformPublishing]))
  const platforms: PostPlatform[] = ['TIKTOK', 'FACEBOOK_REELS', 'YOUTUBE_SHORTS']
  const scoreSummary = (row: ScriptPlatformPublishSummary) => {
    if (row.status === PostStatus.PUBLISHED) return 4
    if (row.postUrl) return 3
    if (row.contentPostId) return 2
    return row.status === PostStatus.PLANNED ? 0 : 1
  }
  for (const [ideaId, ids] of scriptsByIdea) {
    const merged = new Map<PostPlatform, ScriptPlatformPublishSummary>()
    for (const scriptId of ids) {
      for (const row of byScriptId.get(scriptId) ?? []) {
        if (!row.contentPostId && row.status === PostStatus.PLANNED && !row.postUrl) continue
        const prev = merged.get(row.platform)
        if (!prev || scoreSummary(row) > scoreSummary(prev)) merged.set(row.platform, row)
      }
    }
    const ordered = platforms.map((p) => merged.get(p)).filter((x): x is ScriptPlatformPublishSummary => Boolean(x))
    result.set(ideaId, ordered)
  }
  return result
}

export async function attachScriptPlatformSummaries<T extends { id: string }>(
  prisma: PrismaService,
  userId: string,
  rows: T[],
): Promise<(T & { platformPublishing: ScriptPlatformPublishSummary[] })[]> {
  if (rows.length === 0) return []
  const scriptIds = rows.map((r) => r.id)
  const posts = await prisma.contentPost.findMany({
    where: { userId, scriptId: { in: scriptIds } },
    select: {
      id: true,
      scriptId: true,
      platform: true,
      status: true,
      scheduledAt: true,
      publishedAt: true,
      postUrl: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: 'desc' },
  })
  const byScript = new Map<string, Map<PostPlatform, (typeof posts)[number]>>()
  for (const post of posts) {
    if (!post.scriptId) continue
    const bucket = byScript.get(post.scriptId) ?? new Map()
    if (!bucket.has(post.platform)) bucket.set(post.platform, post)
    byScript.set(post.scriptId, bucket)
  }
  const platforms: PostPlatform[] = ['TIKTOK', 'FACEBOOK_REELS', 'YOUTUBE_SHORTS']
  return rows.map((row) => ({
    ...row,
    platformPublishing: platforms.map((platform) => {
      const post = byScript.get(row.id)?.get(platform)
      return {
        platform,
        status: post?.status ?? PostStatus.PLANNED,
        statusLabel: publishingStatusLabel(post ?? null),
        postUrl: isValidPublishPostUrl(post?.postUrl) ? post!.postUrl.trim() : null,
        contentPostId: post?.id ?? null,
        publishedAt: post?.publishedAt?.toISOString() ?? null,
        scheduledAt: post?.scheduledAt?.toISOString() ?? null,
      }
    }),
  }))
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