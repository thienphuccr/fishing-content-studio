import { BadRequestException, Injectable } from '@nestjs/common'
import { IdeaSource, PostStatus, ScriptStatus, VideoJobStatus } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'

/** Chỉ kịch bản có tiền tố này mới được đề xuất xóa (tránh nhầm title [QA]/[SMOKE] thường). */
const SCRIPT_TEST_TITLE_PREFIX = '[FCS-TEST]'

const ACTIVE_JOB_STATUSES: VideoJobStatus[] = [
  VideoJobStatus.QUEUED,
  VideoJobStatus.SYNTHESIZING,
  VideoJobStatus.RENDERING,
]

const LOCKED_POST_STATUSES: PostStatus[] = [
  PostStatus.APPROVED,
  PostStatus.PUBLISHED,
  PostStatus.IN_PRODUCTION,
]

export type CleanupPreviewRelated = {
  sceneCount: number
  generatedImageCount: number
  videoJobs: { id: string; status: string; createdAt: string }[]
  posts: { id: string; status: string; title: string }[]
}

export type CleanupPreviewRow = {
  id: string
  title: string
  reason: string
  eligible: boolean
  blockReason?: string
  related: CleanupPreviewRelated
}

export type CleanupPreview = {
  dryRun: boolean
  executeAllowed: boolean
  ideas: CleanupPreviewRow[]
  scripts: CleanupPreviewRow[]
  counts: { ideas: number; scripts: number; eligibleIdeas: number; eligibleScripts: number }
  warnings: string[]
}

@Injectable()
export class WorkspaceCleanupService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(userId: string, options: { includeDemoIdeas: boolean }): Promise<CleanupPreview> {
    const ideas = await this.findCleanupIdeas(userId, options.includeDemoIdeas)
    const scripts = await this.findCleanupScripts(userId, options.includeDemoIdeas)
    const executeAllowed = process.env.WORKSPACE_CLEANUP_EXECUTE === '1'
    return {
      dryRun: true,
      executeAllowed,
      ideas,
      scripts,
      counts: {
        ideas: ideas.length,
        scripts: scripts.length,
        eligibleIdeas: ideas.filter((r) => r.eligible).length,
        eligibleScripts: scripts.filter((r) => r.eligible).length,
      },
      warnings: [
        'Xóa thật bị khóa mặc định (WORKSPACE_CLEANUP_EXECUTE≠1).',
        'Không xóa theo [QA]/[SMOKE] — chỉ DEMO (opt-in) hoặc script [FCS-TEST].',
        'Không xóa script có VideoJob đang chạy hoặc post APPROVED/PUBLISHED.',
        'File ảnh/video orphan trên storage có thể còn sau xóa DB — chưa dọn tự động.',
      ],
    }
  }

  async execute(userId: string, options: { includeDemoIdeas: boolean; confirm: boolean }) {
    if (!options.confirm) {
      throw new BadRequestException('Cần confirm=true để xóa thật.')
    }
    const preview = await this.preview(userId, options)
    const scriptIds = preview.scripts.filter((s) => s.eligible).map((s) => s.id)
    const ideaIds = preview.ideas.filter((i) => i.eligible).map((i) => i.id)

    if (!scriptIds.length && !ideaIds.length) {
      return {
        ...preview,
        dryRun: false,
        deleted: { ideas: 0, scripts: 0 },
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (scriptIds.length) {
        const stillActive = await tx.videoJob.count({
          where: { userId, scriptId: { in: scriptIds }, status: { in: ACTIVE_JOB_STATUSES } },
        })
        if (stillActive > 0) {
          throw new BadRequestException('Có VideoJob đang chạy — không xóa (race với preview).')
        }
        await tx.script.deleteMany({ where: { userId, id: { in: scriptIds } } })
      }
      if (ideaIds.length) {
        await tx.idea.deleteMany({ where: { userId, id: { in: ideaIds } } })
      }
    })

    return {
      ...preview,
      dryRun: false,
      deleted: { ideas: ideaIds.length, scripts: scriptIds.length },
    }
  }

  private async findCleanupIdeas(userId: string, includeDemoIdeas: boolean): Promise<CleanupPreviewRow[]> {
    if (!includeDemoIdeas) return []

    const rows = await this.prisma.idea.findMany({
      where: { userId, source: IdeaSource.DEMO },
      select: { id: true, title: true },
    })

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      reason: 'Idea nguồn DEMO (includeDemoIdeas=true).',
      eligible: true,
      related: {
        sceneCount: 0,
        generatedImageCount: 0,
        videoJobs: [],
        posts: [],
      },
    }))
  }

  private async findCleanupScripts(userId: string, includeDemoIdeas: boolean): Promise<CleanupPreviewRow[]> {
    const candidates = await this.prisma.script.findMany({
      where: {
        userId,
        status: { in: [ScriptStatus.DRAFT, ScriptStatus.ARCHIVED] },
        OR: [
          { title: { startsWith: SCRIPT_TEST_TITLE_PREFIX, mode: 'insensitive' } },
          ...(includeDemoIdeas ? [{ idea: { is: { source: IdeaSource.DEMO } } }] : []),
        ],
      },
      include: {
        posts: { select: { id: true, status: true, title: true } },
        videoJobs: { select: { id: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
        scenes: { select: { id: true } },
        _count: { select: { scenes: true } },
      },
    })

    const imageCounts = await this.prisma.generatedImageAsset.groupBy({
      by: ['scriptId'],
      where: { userId, scriptId: { in: candidates.map((c) => c.id) } },
      _count: { _all: true },
    })
    const imagesByScript = new Map(imageCounts.map((row) => [row.scriptId!, row._count._all]))

    return candidates.map((script) => {
      const lockedPost = script.posts.some((p) => LOCKED_POST_STATUSES.includes(p.status))
      const activeJob = script.videoJobs.some((j) => ACTIVE_JOB_STATUSES.includes(j.status))
      let eligible = !lockedPost && !activeJob
      let blockReason: string | undefined
      if (lockedPost) {
        eligible = false
        blockReason = 'Có ContentPost APPROVED/PUBLISHED/IN_PRODUCTION.'
      } else if (activeJob) {
        eligible = false
        blockReason = 'Có VideoJob QUEUED/SYNTHESIZING/RENDERING.'
      }

      const reason = script.title.toUpperCase().startsWith(SCRIPT_TEST_TITLE_PREFIX)
        ? 'Tiêu đề [FCS-TEST] (kịch bản thử có chủ đích).'
        : 'Gắn idea DEMO (includeDemoIdeas=true).'

      return {
        id: script.id,
        title: script.title,
        reason,
        eligible,
        blockReason,
        related: {
          sceneCount: script._count.scenes,
          generatedImageCount: imagesByScript.get(script.id) ?? 0,
          videoJobs: script.videoJobs.map((j) => ({
            id: j.id,
            status: j.status,
            createdAt: j.createdAt.toISOString(),
          })),
          posts: script.posts.map((p) => ({ id: p.id, status: p.status, title: p.title })),
        },
      }
    })
  }
}