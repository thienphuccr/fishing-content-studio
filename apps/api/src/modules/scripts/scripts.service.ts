import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, ScriptStatus } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { rethrowUnique } from '../../common/prisma-errors'
import { PrismaService } from '../../database/prisma.service'
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto'
import { parseScriptDraft, totalNarrationChars } from '../llm/llm-schema'
import { LLM_ADAPTER, type LlmAdapter, type LlmDraft } from '../llm/llm.types'
import { DEFAULT_TTS_VOICE } from '../tts/tts.types'
import { CreateScriptDto, CreateScriptSceneDto } from './dto/create-script.dto'
import { GenerateDraftDto } from './dto/generate-draft.dto'
import { SCRIPT_SORT_FIELDS, QueryScriptDto } from './dto/query-script.dto'
import { ReorderScenesDto } from './dto/reorder-scenes.dto'
import { UpdateSceneDto } from './dto/update-scene.dto'
import { UpdateScriptDto } from './dto/update-script.dto'

const sceneInclude = { scenes: { orderBy: { sceneOrder: 'asc' as const } } }
const AI_DRAFT_NOTE = 'Bản nháp AI. Hãy kiểm tra lời thoại trước khi dựng video.'

@Injectable()
export class ScriptsService {
  private readonly generating = new Set<string>()

  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_ADAPTER) private readonly llm: LlmAdapter,
  ) {}

  async list(userId: string, query: QueryScriptDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.ScriptWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.ideaId ? { ideaId: query.ideaId } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { hook: { contains: query.search, mode: 'insensitive' } },
              { caption: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.script.findMany({
        where,
        include: sceneInclude,
        orderBy: orderByField(query.sort, SCRIPT_SORT_FIELDS, 'updatedAt', query.order),
        skip,
        take,
      }),
      this.prisma.script.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: sceneInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    return row
  }

  async create(userId: string, dto: CreateScriptDto) {
    const ideaId = await this.ownedIdeaId(userId, dto.ideaId)
    try {
      return await this.prisma.script.create({
        data: {
          userId,
          ideaId,
          title: dto.title.trim(),
          hook: dto.hook ?? '',
          introduction: dto.introduction ?? '',
          mainContent: dto.mainContent ?? '',
          conclusion: dto.conclusion ?? '',
          caption: dto.caption ?? '',
          hashtags: dto.hashtags ?? [],
          estimatedDuration: dto.estimatedDuration ?? 0,
          voiceStyle: dto.voiceStyle ?? '',
          status: dto.status,
          scenes: {
            create: (dto.scenes ?? []).map((scene, index) => ({
              sceneOrder: scene.sceneOrder ?? index + 1,
              duration: scene.duration ?? 0,
              narration: scene.narration ?? '',
              visualDescription: scene.visualDescription ?? '',
              screenText: scene.screenText ?? '',
              transition: scene.transition ?? '',
            })),
          },
        },
        include: sceneInclude,
      })
    } catch (error) {
      rethrowUnique(error, 'sceneOrder already exists on this script.')
    }
  }

  async update(userId: string, id: string, dto: UpdateScriptDto) {
    await this.get(userId, id)
    const ideaId = dto.ideaId === undefined ? undefined : await this.ownedIdeaId(userId, dto.ideaId)
    return this.prisma.script.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title.trim() } : {}),
        ...(ideaId !== undefined ? { ideaId } : {}),
        ...(dto.hook != null ? { hook: dto.hook } : {}),
        ...(dto.introduction != null ? { introduction: dto.introduction } : {}),
        ...(dto.mainContent != null ? { mainContent: dto.mainContent } : {}),
        ...(dto.conclusion != null ? { conclusion: dto.conclusion } : {}),
        ...(dto.caption != null ? { caption: dto.caption } : {}),
        ...(dto.hashtags != null ? { hashtags: dto.hashtags } : {}),
        ...(dto.estimatedDuration != null ? { estimatedDuration: dto.estimatedDuration } : {}),
        ...(dto.voiceStyle != null ? { voiceStyle: dto.voiceStyle } : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
      },
      include: sceneInclude,
    })
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.script.delete({ where: { id } })
    return { ok: true }
  }

  async listScenes(userId: string, scriptId: string, query: PaginationQueryDto) {
    await this.get(userId, scriptId)
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where = { scriptId }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.scriptScene.findMany({
        where,
        orderBy: { sceneOrder: 'asc' as const },
        skip,
        take,
      }),
      this.prisma.scriptScene.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async getScene(userId: string, scriptId: string, sceneId: string) {
    await this.get(userId, scriptId)
    const row = await this.prisma.scriptScene.findFirst({ where: { id: sceneId, scriptId } })
    if (!row) throw new NotFoundException('Không tìm thấy cảnh.')
    return row
  }

  async addScene(userId: string, scriptId: string, dto: CreateScriptSceneDto) {
    await this.get(userId, scriptId)
    const last = await this.prisma.scriptScene.findFirst({
      where: { scriptId },
      orderBy: { sceneOrder: 'desc' },
    })
    const sceneOrder = dto.sceneOrder ?? (last ? last.sceneOrder + 1 : 1)
    try {
      return await this.prisma.scriptScene.create({
        data: {
          scriptId,
          sceneOrder,
          duration: dto.duration ?? 0,
          narration: dto.narration ?? '',
          visualDescription: dto.visualDescription ?? '',
          screenText: dto.screenText ?? '',
          transition: dto.transition ?? '',
        },
      })
    } catch (error) {
      rethrowUnique(error, 'sceneOrder already exists on this script.')
    }
  }

  async updateScene(userId: string, scriptId: string, sceneId: string, dto: UpdateSceneDto) {
    await this.getScene(userId, scriptId, sceneId)
    if (dto.sceneOrder != null) {
      const clash = await this.prisma.scriptScene.findFirst({
        where: { scriptId, sceneOrder: dto.sceneOrder, NOT: { id: sceneId } },
      })
      if (clash) throw new BadRequestException('sceneOrder already exists on this script.')
    }
    return this.prisma.scriptScene.update({
      where: { id: sceneId },
      data: dto,
    })
  }

  async removeScene(userId: string, scriptId: string, sceneId: string) {
    await this.getScene(userId, scriptId, sceneId)
    await this.prisma.scriptScene.delete({ where: { id: sceneId } })
    return { ok: true }
  }

  async reorderScenes(userId: string, scriptId: string, dto: ReorderScenesDto) {
    await this.get(userId, scriptId)
    const existing = await this.prisma.scriptScene.findMany({ where: { scriptId } })
    const existingIds = new Set(existing.map((scene) => scene.id))
    if (dto.sceneIds.length !== existing.length || dto.sceneIds.some((id) => !existingIds.has(id))) {
      throw new BadRequestException('sceneIds must include every scene of this script exactly once.')
    }
    await this.prisma.$transaction(async (tx) => {
      for (const [index, id] of dto.sceneIds.entries()) {
        await tx.scriptScene.update({
          where: { id },
          data: { sceneOrder: -(index + 1) },
        })
      }
      for (const [index, id] of dto.sceneIds.entries()) {
        await tx.scriptScene.update({
          where: { id },
          data: { sceneOrder: index + 1 },
        })
      }
    })
    return this.prisma.scriptScene.findMany({
      where: { scriptId },
      orderBy: { sceneOrder: 'asc' },
    })
  }

  async generateDraft(userId: string, dto: GenerateDraftDto) {
    const topicRaw = dto.topic?.trim() ?? ''
    const ideaId = await this.ownedIdeaId(userId, dto.ideaId)
    if (!ideaId && !topicRaw) {
      throw new BadRequestException('Cần ideaId hoặc chủ đề.')
    }

    let topic = topicRaw
    let category: string | undefined
    let extra: string | undefined
    if (ideaId) {
      const idea = await this.prisma.idea.findFirst({ where: { id: ideaId, userId } })
      if (!idea) throw new BadRequestException('Idea does not belong to the current user.')
      topic = topicRaw || idea.title
      category = idea.category
      extra = [idea.description, idea.contentAngle, idea.notes].filter(Boolean).join('\n')
    }

    if (this.generating.has(userId)) {
      throw new ConflictException('Đang tạo bản nháp. Đợi xong rồi thử lại.')
    }
    this.generating.add(userId)
    try {
      let raw: unknown
      try {
        raw = await this.llm.generateDraft({ topic, category, extra })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Không tạo được bản nháp.'
        throw new BadRequestException(message)
      }

      let draft: LlmDraft
      try {
        draft = parseScriptDraft(raw)
      } catch (error) {
        throw new BadRequestException(error instanceof Error ? error.message : 'Bản nháp AI không hợp lệ.')
      }

      return await this.persistGeneratedDraft(userId, ideaId, draft)
    } finally {
      this.generating.delete(userId)
    }
  }

  private async persistGeneratedDraft(userId: string, ideaId: string | null, draft: LlmDraft) {
    const narrationChars = totalNarrationChars(draft)
    const estimatedDuration = Math.min(60, Math.max(15, Math.round(narrationChars / 14)))
    const sceneCount = draft.scenes.length
    const hashtags = draft.hashtags.map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.script.create({
        data: {
          userId,
          ideaId,
          title: draft.title,
          hook: draft.hook,
          introduction: AI_DRAFT_NOTE,
          mainContent: draft.scenes.map((scene) => scene.narration).join('\n\n'),
          conclusion: draft.cta,
          caption: draft.caption,
          hashtags,
          estimatedDuration,
          voiceStyle: DEFAULT_TTS_VOICE,
          status: ScriptStatus.DRAFT,
          scenes: {
            create: draft.scenes.map((scene, index) => ({
              sceneOrder: index + 1,
              duration: Math.max(1, Math.round(estimatedDuration / sceneCount)),
              narration: scene.narration,
              visualDescription: scene.visualDescription,
              screenText: scene.screenText ?? '',
              transition: '',
            })),
          },
        },
        include: sceneInclude,
      })
      if (process.env.FAKE_LLM_FAIL === 'persist') {
        throw new Error('forced persist failure')
      }
      return created
    })
  }

  private async ownedIdeaId(userId: string, ideaId?: string | null) {
    if (ideaId == null || ideaId === '') return null
    const idea = await this.prisma.idea.findFirst({ where: { id: ideaId, userId } })
    if (!idea) throw new BadRequestException('Idea does not belong to the current user.')
    return idea.id
  }
}
