import { BadRequestException, Injectable } from '@nestjs/common'
import { IdeaSource, PostStatus, ScriptStatus } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'

const TEST_TITLE_PATTERN = /(\[SMOKE|\[QA|TEST-4B|^\s*SMOKE-)/i

export type CleanupPreview = {
  dryRun: boolean
  ideas: { id: string; title: string }[]
  scripts: { id: string; title: string }[]
  counts: { ideas: number; scripts: number }
}

@Injectable()
export class WorkspaceCleanupService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(userId: string, options: { includeDemoIdeas: boolean }): Promise<CleanupPreview> {
    const ideas = await this.findCleanupIdeas(userId, options.includeDemoIdeas)
    const scripts = await this.findCleanupScripts(userId)
    return {
      dryRun: true,
      ideas,
      scripts,
      counts: { ideas: ideas.length, scripts: scripts.length },
    }
  }

  async execute(userId: string, options: { includeDemoIdeas: boolean; confirm: boolean }) {
    if (!options.confirm) {
      throw new BadRequestException('Cần confirm=true để xóa thật.')
    }
    const preview = await this.preview(userId, options)
    if (!preview.counts.ideas && !preview.counts.scripts) {
      return { ...preview, dryRun: false, deleted: { ideas: 0, scripts: 0 } }
    }

    const scriptIds = preview.scripts.map((s) => s.id)
    const ideaIds = preview.ideas.map((i) => i.id)

    await this.prisma.$transaction(async (tx) => {
      if (scriptIds.length) {
        await tx.script.deleteMany({ where: { userId, id: { in: scriptIds } } })
      }
      if (ideaIds.length) {
        await tx.idea.deleteMany({ where: { userId, id: { in: ideaIds } } })
      }
    })

    return {
      dryRun: false,
      deleted: { ideas: ideaIds.length, scripts: scriptIds.length },
      counts: preview.counts,
    }
  }

  private async findCleanupIdeas(userId: string, includeDemoIdeas: boolean) {
    const rows = await this.prisma.idea.findMany({
      where: {
        userId,
        OR: [
          ...(includeDemoIdeas ? [{ source: IdeaSource.DEMO }] : []),
          { title: { contains: '[SMOKE', mode: 'insensitive' as const } },
          { title: { contains: '[QA', mode: 'insensitive' as const } },
          { title: { contains: 'SMOKE-4B', mode: 'insensitive' as const } },
        ],
      },
      select: { id: true, title: true },
    })
    return rows
  }

  private async findCleanupScripts(userId: string) {
    const candidates = await this.prisma.script.findMany({
      where: {
        userId,
        status: { in: [ScriptStatus.DRAFT, ScriptStatus.ARCHIVED] },
        OR: [
          { title: { contains: '[SMOKE', mode: 'insensitive' } },
          { title: { contains: '[QA', mode: 'insensitive' } },
          { title: { contains: 'SMOKE-4B', mode: 'insensitive' } },
        ],
      },
      include: {
        posts: { select: { status: true } },
        videoJobs: { select: { id: true, status: true } },
      },
    })

    return candidates
      .filter((script) => {
        const lockedStatuses: PostStatus[] = [PostStatus.APPROVED, PostStatus.PUBLISHED, PostStatus.IN_PRODUCTION]
        const lockedPost = script.posts.some((p) => lockedStatuses.includes(p.status))
        return !lockedPost
      })
      .map((s) => ({ id: s.id, title: s.title }))
  }
}