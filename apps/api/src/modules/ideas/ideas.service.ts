import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { IdeaCategory, IdeaPriority, IdeaSource, IdeaStatus, Prisma, ScriptStatus } from '@prisma/client'
import { orderByFieldWithId, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import {
  CONTENT_PILLARS,
  formatIdeaContentPillarNote,
  IDEA_LAB_EPISODE_PREFIX,
  IDEA_PILLAR_NOTE_PREFIX,
  isContentPillar,
  type ContentPillar,
  mergeIdeaNotesMetadata,
  maxLabEpisodeInNotesList,
  nextLabEpisodesAfterMax,
  parseFreeformNotesBody,
  parseLabEpisodeFromNotes,
} from '@fcs/shared'
import { logQuickIdeaClassifyRejected, runClassifyQuickIdeaTitle } from '../llm/classify-quick-idea'
import type { QuickIdeaClassify } from '../llm/llm-quick-idea-classify'
import { quickIdeaClassifyUserMessage } from '../llm/llm-quick-idea-classify'
import { buildLlmFailureLog, mapLlmErrorToHttpException } from '../llm/llm-error'
import { suggestLlmGenerateCount } from '../llm/llm-idea-suggest-batch'
import {
  buildSuggestIdeasStatsLog,
  runIdeaSuggestPipeline,
} from '../llm/llm-idea-suggest-pipeline'
import { LLM_ADAPTER, type LlmAdapter, type SuggestIdeasResponse } from '../llm/llm.types'
import { CreateIdeaDto } from './dto/create-idea.dto'
import { CreateQuickIdeaDto } from './dto/create-quick-idea.dto'
import { IDEA_SORT_FIELDS, QueryIdeaDto } from './dto/query-idea.dto'
import { SuggestIdeasDto } from './dto/suggest-ideas.dto'
import { UpdateIdeaDto } from './dto/update-idea.dto'
import {
  attachIdeaPlatformPublishing,
  countPublishedScriptsByIdea,
  mapTiktokUrlsByScriptId,
  pickTiktokUrlForIdea,
} from '../scripts/script-publish'

@Injectable()
export class IdeasService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_ADAPTER) private readonly llm: LlmAdapter,
  ) {}

  async pillarCounts(userId: string) {
    const pairs = await Promise.all(
      CONTENT_PILLARS.map(async (pillar) => {
        const count = await this.prisma.idea.count({
          where: { userId, notes: { contains: `${IDEA_PILLAR_NOTE_PREFIX}${pillar}` } },
        })
        return [pillar, count] as const
      }),
    )
    return { counts: Object.fromEntries(pairs) as Record<ContentPillar, number> }
  }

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
            select: { id: true, ideaId: true, status: true, updatedAt: true },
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
    const publishedScriptIds = scripts
      .filter((s) => s.status === ScriptStatus.PUBLISHED)
      .map((s) => s.id)
    const urlByScript = await mapTiktokUrlsByScriptId(this.prisma, userId, publishedScriptIds)
    const platformByIdea = await attachIdeaPlatformPublishing(this.prisma, userId, scriptsByIdea)
    const enriched = data.map((row) => {
      const linkedIds = scriptsByIdea.get(row.id) ?? []
      const scriptCount = linkedIds.length
      const publishedScriptCount = publishTallies.get(row.id)?.publishedScriptCount ?? 0
      const linkedScriptId = scriptCount === 1 ? linkedIds[0]! : null
      return {
        ...row,
        scriptCount,
        publishedScriptCount,
        linkedScriptId,
        tiktokUrl: pickTiktokUrlForIdea(row.id, linkedScriptId, scripts, urlByScript),
        platformPublishing: platformByIdea.get(row.id) ?? [],
      }
    })
    return paginated(enriched, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.idea.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy ý tưởng.')
    const scripts = await this.prisma.script.findMany({
      where: { userId, ideaId: id },
      select: { id: true, ideaId: true, status: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
    })
    const scriptCount = scripts.length
    const publishedScriptCount =
      scripts.filter((script) => script.status === ScriptStatus.PUBLISHED).length
    const linkedScriptId = scriptCount === 1 ? scripts[0]!.id : null
    const urlByScript = await mapTiktokUrlsByScriptId(
      this.prisma,
      userId,
      scripts.filter((s) => s.status === ScriptStatus.PUBLISHED).map((s) => s.id),
    )
    return {
      ...row,
      scriptCount,
      publishedScriptCount,
      linkedScriptId,
      tiktokUrl: pickTiktokUrlForIdea(id, linkedScriptId, scripts, urlByScript),
    }
  }

  async peekNextLabEpisodes(userId: string, count = 1) {
    const rows = await this.listLabEpisodeRows(userId)
    const max = maxLabEpisodeInNotesList(rows.map((row) => row.notes))
    return { episodes: nextLabEpisodesAfterMax(max, count), max }
  }

  async create(userId: string, dto: CreateIdeaDto) {
    const notes = dto.notes ?? ''
    await this.assertLabEpisodeAvailable(userId, notes)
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
        notes,
      },
    })
  }

  async createQuick(userId: string, dto: CreateQuickIdeaDto) {
    const title = dto.title.trim()
    const defaults = {
      priority: 'MEDIUM' as const,
      status: 'BACKLOG' as const,
      source: IdeaSource.MANUAL,
    }
    const started = Date.now()
    const attempt = await runClassifyQuickIdeaTitle(this.llm, title)
    logQuickIdeaClassifyRejected(title, attempt, Date.now() - started)

    if (attempt.classified) {
      const payload = this.quickClassifyToIdeaData(title, attempt.classified, defaults)
      const idea = await this.prisma.idea.create({ data: { userId, ...payload } })
      return this.wrapQuickIdeaResponse(idea, attempt, true, 'create')
    }

    const idea = await this.prisma.idea.create({
      data: {
        userId,
        title,
        description: '',
        category: IdeaCategory.FISHING_TIPS,
        targetAudience: '',
        contentAngle: '',
        ...defaults,
        notes: '',
      },
    })
    return this.wrapQuickIdeaResponse(idea, attempt, false, 'create')
  }

  async enrichQuickMetadata(userId: string, id: string) {
    const existing = await this.get(userId, id)
    const title = existing.title.trim()
    const started = Date.now()
    const attempt = await runClassifyQuickIdeaTitle(this.llm, title)
    logQuickIdeaClassifyRejected(title, attempt, Date.now() - started)

    if (!attempt.classified) {
      return {
        ...existing,
        meta: this.buildQuickIdeaMeta(attempt, false, 'enrich'),
      }
    }

    const payload = this.quickClassifyToIdeaData(title, attempt.classified, {
      priority: existing.priority,
      status: existing.status,
      source: existing.source,
    })
    const freeBody = parseFreeformNotesBody(existing.notes ?? '')
    const notes = mergeIdeaNotesMetadata(freeBody, {
      contentPillar: attempt.classified.pillar,
      contentGoal: attempt.classified.contentGoal ?? null,
      labEpisode: parseLabEpisodeFromNotes(existing.notes ?? '') ?? null,
    })
    await this.assertLabEpisodeAvailable(userId, notes, id)
    await this.prisma.idea.update({
      where: { id },
      data: {
        description: payload.description,
        category: payload.category,
        targetAudience: payload.targetAudience,
        contentAngle: payload.contentAngle,
        notes,
      },
    })
    const refreshed = await this.get(userId, id)
    return { ...refreshed, meta: this.buildQuickIdeaMeta(attempt, true, 'enrich') }
  }

  async update(userId: string, id: string, dto: UpdateIdeaDto) {
    await this.get(userId, id)
    if (dto.notes != null) {
      await this.assertLabEpisodeAvailable(userId, dto.notes, id, undefined)
    }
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
    return this.createFromSuggestions(userId, [payload]).then((rows) => rows[0]!)
  }

  async createFromSuggestions(
    userId: string,
    payloads: Array<{
      title: string
      hook: string
      contentAngle: string
      targetAudience: string
      appealReason: string
      suggestedCategory: string
      pillar?: string
    }>,
  ) {
    if (payloads.length === 0) return []
    return this.prisma.$transaction(async (tx) => {
      const episodes = await this.allocateNextLabEpisodes(userId, payloads.length, tx)
      const created: Awaited<ReturnType<PrismaService['idea']['create']>>[] = []
      for (let index = 0; index < payloads.length; index++) {
        const payload = payloads[index]!
        let category: IdeaCategory = IdeaCategory.FISHING_TIPS
        const cat = payload.suggestedCategory as IdeaCategory
        if (Object.values(IdeaCategory).includes(cat)) category = cat
        const baseNotes =
          payload.pillar && isContentPillar(payload.pillar) ? formatIdeaContentPillarNote(payload.pillar) : ''
        const notes = mergeIdeaNotesMetadata(baseNotes, { labEpisode: episodes[index] })
        await this.assertLabEpisodeAvailable(userId, notes, undefined, tx)
        created.push(
          await tx.idea.create({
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
              notes,
            },
          }),
        )
      }
      return created
    })
  }

  private quickClassifyToIdeaData(
    title: string,
    classified: QuickIdeaClassify,
    defaults: { priority: IdeaPriority; status: IdeaStatus; source: IdeaSource },
  ) {
    const notes = mergeIdeaNotesMetadata('', {
      contentPillar: classified.pillar,
      contentGoal: classified.contentGoal ?? null,
      labEpisode: null,
    })
    return {
      title,
      description: classified.description,
      category: classified.category,
      targetAudience: classified.targetAudience,
      contentAngle: classified.contentAngle,
      ...defaults,
      notes,
    }
  }

  private buildQuickIdeaMeta(
    attempt: Awaited<ReturnType<typeof runClassifyQuickIdeaTitle>>,
    enriched: boolean,
    mode: 'create' | 'enrich' = 'create',
  ) {
    const reason = attempt.reason
    const detailMessage = quickIdeaClassifyUserMessage(reason, attempt.detail)
    let userMessage = ''
    if (!enriched) {
      if (mode === 'enrich' && detailMessage) {
        userMessage = detailMessage
      } else if (mode === 'enrich') {
        userMessage = 'Không bổ sung được metadata AI. Vui lòng thử lại sau.'
      } else {
        userMessage =
          `Đã lưu ý tưởng, nhưng AI chưa bổ sung được thông tin. ${detailMessage}`.trim()
      }
    }
    return {
      enrichedBy: enriched ? ('gemini' as const) : null,
      classifyReason: reason,
      classifyDetail: attempt.detail,
      userMessage: userMessage || undefined,
    }
  }

  private wrapQuickIdeaResponse(
    idea: Awaited<ReturnType<PrismaService['idea']['create']>>,
    attempt: Awaited<ReturnType<typeof runClassifyQuickIdeaTitle>>,
    enriched: boolean,
    mode: 'create' | 'enrich',
  ) {
    return {
      ...idea,
      scriptCount: 0,
      publishedScriptCount: 0,
      linkedScriptId: null,
      meta: this.buildQuickIdeaMeta(attempt, enriched, mode),
    }
  }

  private listLabEpisodeRows(userId: string, excludeId?: string, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma
    return client.idea.findMany({
      where: {
        userId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        notes: { contains: IDEA_LAB_EPISODE_PREFIX },
      },
      select: { id: true, notes: true, title: true },
    })
  }

  private async allocateNextLabEpisodes(
    userId: string,
    count: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number[]> {
    const rows = await this.listLabEpisodeRows(userId, undefined, tx)
    const max = maxLabEpisodeInNotesList(rows.map((row) => row.notes))
    return nextLabEpisodesAfterMax(max, count)
  }

  private async assertLabEpisodeAvailable(
    userId: string,
    notes: string,
    excludeId?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const episode = parseLabEpisodeFromNotes(notes)
    if (episode == null) return
    const rows = await this.listLabEpisodeRows(userId, excludeId, tx)
    const conflict = rows.find((row) => parseLabEpisodeFromNotes(row.notes) === episode)
    if (conflict) {
      throw new BadRequestException(
        `Số tập FT #${episode} đã gán cho «${conflict.title}». Chọn số khác hoặc bỏ trống.`,
      )
    }
  }
}
