import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { IdeaCategory, IdeaSource, Prisma, ScriptStatus } from '@prisma/client'
import { orderByFieldWithId, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import { formatIdeaContentPillarNote, IDEA_PILLAR_NOTE_PREFIX, isContentPillar } from '@fcs/shared'
import { buildLlmFailureLog, mapLlmErrorToHttpException } from '../llm/llm-error'
import { suggestLlmGenerateCount } from '../llm/llm-idea-suggest-batch'
import {
  buildSuggestIdeasStatsLog,
  runIdeaSuggestPipeline,
} from '../llm/llm-idea-suggest-pipeline'
import { LLM_ADAPTER, type LlmAdapter, type SuggestIdeasResponse } from '../llm/llm.types'
import { CreateIdeaDto } from './dto/create-idea.dto'
import { IDEA_SORT_FIELDS, QueryIdeaDto } from './dto/query-idea.dto'
import { SuggestIdeasDto } from './dto/suggest-ideas.dto'
import { UpdateIdeaDto } from './dto/update-idea.dto'
import { countPublishedScriptsByIdea } from '../scripts/script-publish'

@Injectable()
export class IdeasService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_ADAPTER) private readonly llm: LlmAdapter,
  ) {}

  async list(userId: string, query: QueryIdeaDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.IdeaWhereInput = {
      userId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.pillar && isContentPillar(query.pillar)
        ? { notes: { contains: `${IDEA_PILLAR_NOTE_PREFIX}${query.pillar}` } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
              { notes: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.idea.findMany({
        where,
        orderBy: orderByFieldWithId(query.sort, IDEA_SORT_FIELDS, 'createdAt', query.order),
        skip,
        take,
      }),
      this.prisma.idea.count({ where }),
    ])
    const ideaIds = data.map((row) => row.id)
    const scripts =
      ideaIds.length === 0
        ? []
        : await this.prisma.script.findMany({
            where: { userId, ideaId: { in: ideaIds } },
            select: { id: true, ideaId: true, status: true },
            orderBy: { updatedAt: 'desc' },
          })
    const scriptsByIdea = new Map<string, string[]>()
    for (const script of scripts) {
      if (!script.ideaId) continue
      const bucket = scriptsByIdea.get(script.ideaId) ?? []
      bucket.push(script.id)
      scriptsByIdea.set(script.ideaId, bucket)
    }
    const publishTallies = countPublishedScriptsByIdea(scripts)
    const enriched = data.map((row) => {
      const linkedIds = scriptsByIdea.get(row.id) ?? []
      const scriptCount = linkedIds.length
      const publishedScriptCount = publishTallies.get(row.id)?.publishedScriptCount ?? 0
      return {
        ...row,
        scriptCount,
        publishedScriptCount,
        linkedScriptId: scriptCount === 1 ? linkedIds[0]! : null,
      }
    })
    return paginated(enriched, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.idea.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy ý tưởng.')
    const scripts = await this.prisma.script.findMany({
      where: { userId, ideaId: id },
      select: { id: true, ideaId: true, status: true },
      orderBy: { updatedAt: 'desc' },
    })
    const scriptCount = scripts.length
    const publishedScriptCount =
      scripts.filter((script) => script.status === ScriptStatus.PUBLISHED).length
    return {
      ...row,
      scriptCount,
      publishedScriptCount,
      linkedScriptId: scriptCount === 1 ? scripts[0]!.id : null,
    }
  }

  create(userId: string, dto: CreateIdeaDto) {
    return this.prisma.idea.create({
      data: {
        userId,
        title: dto.title.trim(),
        description: dto.description ?? '',
        category: dto.category,
        targetAudience: dto.targetAudience ?? '',
        contentAngle: dto.contentAngle ?? '',
        priority: dto.priority,
        status: dto.status,
        source: dto.source,
        notes: dto.notes ?? '',
      },
    })
  }

  async update(userId: string, id: string, dto: UpdateIdeaDto) {
    await this.get(userId, id)
    return this.prisma.idea.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title.trim() } : {}),
        ...(dto.description != null ? { description: dto.description } : {}),
        ...(dto.category != null ? { category: dto.category } : {}),
        ...(dto.targetAudience != null ? { targetAudience: dto.targetAudience } : {}),
        ...(dto.contentAngle != null ? { contentAngle: dto.contentAngle } : {}),
        ...(dto.priority != null ? { priority: dto.priority } : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
        ...(dto.source != null ? { source: dto.source } : {}),
        ...(dto.notes != null ? { notes: dto.notes } : {}),
      },
    })
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.idea.delete({ where: { id } })
    return { ok: true }
  }

  async suggestIdeas(userId: string, dto: SuggestIdeasDto): Promise<SuggestIdeasResponse> {
    const requested = dto.count
    const llmRequested = suggestLlmGenerateCount(requested)
    const existing = await this.prisma.idea.findMany({
      where: { userId },
      select: { title: true, description: true, contentAngle: true },
      take: 500,
    })
    const existingTopicSummaries = existing.map((row) => {
    const angle = row.contentAngle.trim().split(/\r?\n/)[0]?.trim() ?? ''
    return angle ? `• ${row.title} — ${angle.slice(0, 140)}` : `• ${row.title}`
  })
    const started = Date.now()
    let raw: unknown
    try {
      raw = await this.llm.suggestIdeas({
        pillars: dto.pillars,
        count: requested,
        generateCount: llmRequested,
        existingTitles: existing.map((row) => row.title),
        existingHooks: existing.map((row) => row.description).filter((text) => text.trim().length > 0),
        existingContentAngles: existing
          .map((row) => row.contentAngle)
          .filter((text) => text.trim().length > 0),
        existingTopicSummaries,
      })
    } catch (error) {
      const log = buildLlmFailureLog(error, Date.now() - started, 'suggest')
      console.warn(JSON.stringify(log))
      throw mapLlmErrorToHttpException(error, 'suggest')
    }
    try {
      const allowedPillars = dto.pillars?.filter(isContentPillar)
      const { suggestions, meta } = runIdeaSuggestPipeline({
        raw,
        requested,
        llmRequested,
        allowedPillars,
        existing: existing.map((row) => ({
          title: row.title,
          contentAngle: row.contentAngle,
          hook: row.description,
        })),
      })
      console.info(JSON.stringify(buildSuggestIdeasStatsLog(meta)))
      if (suggestions.length === 0) {
        throw new BadRequestException(
          'AI không trả gợi ý hợp lệ (trùng, quá chung hoặc không đạt chất lượng). Thử lại hoặc đổi nhóm nội dung.',
        )
      }
      return {
        suggestions,
        meta: {
          requested,
          returned: meta.returned,
          shortfall: meta.shortfall,
          ...(meta.message ? { message: meta.message } : {}),
        },
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error
      throw new BadRequestException(error instanceof Error ? error.message : 'Gợi ý không hợp lệ.')
    }
  }

  createFromSuggestion(
    userId: string,
    payload: {
      title: string
      hook: string
      contentAngle: string
      targetAudience: string
      appealReason: string
      suggestedCategory: string
      pillar?: string
    },
  ) {
    let category: IdeaCategory = IdeaCategory.FISHING_TIPS
    const cat = payload.suggestedCategory as IdeaCategory
    if (Object.values(IdeaCategory).includes(cat)) category = cat

    return this.prisma.idea.create({
      data: {
        userId,
        title: payload.title.trim(),
        description: payload.hook.trim(),
        category,
        targetAudience: payload.targetAudience.trim(),
        contentAngle: [payload.contentAngle.trim(), `Lý do hấp dẫn: ${payload.appealReason.trim()}`]
          .filter(Boolean)
          .join('\n'),
        priority: 'MEDIUM',
        status: 'BACKLOG',
        source: IdeaSource.RESEARCH,
        notes:
          payload.pillar && isContentPillar(payload.pillar) ? formatIdeaContentPillarNote(payload.pillar) : '',
      },
    })
  }
}
