import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { PostStatus, Prisma, ScriptProductionMode, ScriptStatus, VideoJobStatus } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { rethrowUnique } from '../../common/prisma-errors'
import fs from 'node:fs/promises'
import { PrismaService } from '../../database/prisma.service'
import { generatedImageFile } from '../video-jobs/storage-paths'
import { FootageService } from '../footage/footage.service'
import {
  GeneratedImageService,
  generatedImageEmbed,
  withImagePreviewUrl,
} from '../image-generation/generated-image.service'
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto'
import { buildDraftValidationFailureLog } from '../llm/llm-draft-validation'
import { buildLlmFailureLog, mapLlmErrorToHttpException } from '../llm/llm-error'
import { buildIdeaContextFromRow } from '../llm/llm-idea-script-context'
import { estimateDraftDurationSeconds, parseScriptDraft } from '../llm/llm-schema'
import {
  DEFAULT_TARGET_DURATION_SEC,
  estimateDraftTimelineSeconds,
  resolveContentPillarForIdea,
  resolveDraftPlan,
  stripIdeaMetadataFromNotes,
} from '@fcs/shared'
import { formatVisualBibleBlock } from '../llm/llm-visual'
import { LLM_ADAPTER, type LlmAdapter, type LlmDraft } from '../llm/llm.types'
import { DEFAULT_TTS_VOICE } from '../tts/tts.types'
import { syncIdeaAfterMarkPublished, syncIdeaAfterScriptCreated } from '../ideas/idea-status-sync'
import { CreateScriptDto, CreateScriptSceneDto } from './dto/create-script.dto'
import { GenerateDraftDto } from './dto/generate-draft.dto'
import { SCRIPT_SORT_FIELDS, QueryScriptDto } from './dto/query-script.dto'
import { ReorderScenesDto } from './dto/reorder-scenes.dto'
import { UpdateSceneDto } from './dto/update-scene.dto'
import { UpdateScriptDto } from './dto/update-script.dto'
import { MarkScriptPublishedDto } from './dto/mark-script-published.dto'
import { attachScriptPublishInfo, normalizeTiktokUrl, parsePublishedAt } from './script-publish'
import { assertScriptReadyVideoForMarkPublished, scriptHasReadyVideoFile } from './script-publish-video'
import { presentScriptTiktokCover } from './script-tiktok-cover'

const footageEmbed = {
  select: {
    id: true,
    originalName: true,
    durationMs: true,
    format: true,
    width: true,
    height: true,
  },
} as const

const sceneRowInclude = { footage: footageEmbed, generatedImage: generatedImageEmbed } as const

const sceneInclude = {
  scenes: { orderBy: { sceneOrder: 'asc' as const }, include: sceneRowInclude },
}

const scriptDetailInclude = {
  ...sceneInclude,
  sourceFootage: footageEmbed,
}
const AI_DRAFT_NOTE = 'Bản nháp AI. Hãy kiểm tra lời thoại trước khi dựng video.'
const COMPLETED_VIDEO_STATUS = VideoJobStatus.PREVIEW_READY

@Injectable()
export class ScriptsService {
  private readonly logger = new Logger(ScriptsService.name)
  private readonly generating = new Set<string>()

  constructor(
    private readonly prisma: PrismaService,
    private readonly footage: FootageService,
    private readonly generatedImages: GeneratedImageService,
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
        include: scriptDetailInclude,
        orderBy: orderByField(query.sort, SCRIPT_SORT_FIELDS, 'updatedAt', query.order),
        skip,
        take,
      }),
      this.prisma.script.count({ where }),
    ])
    const mapped = data.map(mapScriptRow)
    const enriched = await this.attachVideoCounts(userId, mapped)
    const withPublish = await attachScriptPublishInfo(this.prisma, userId, enriched)
    return paginated(withPublish, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: scriptDetailInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const [enriched] = await this.attachVideoCounts(userId, [mapScriptRow(row)])
    const [withPublish] = await attachScriptPublishInfo(this.prisma, userId, [enriched])
    const readyVideoForPublish =
      withPublish.status === ScriptStatus.PUBLISHED
        ? true
        : withPublish.status === ScriptStatus.APPROVED
          ? await scriptHasReadyVideoFile(this.prisma, userId, id)
          : false
    return { ...withPublish, readyVideoForPublish }
  }

  async create(userId: string, dto: CreateScriptDto) {
    const ideaId = await this.ownedIdeaId(userId, dto.ideaId)
    const production = await this.resolveProductionFields(userId, {
      productionMode: dto.productionMode,
      sourceFootageId: dto.sourceFootageId,
    })
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.script.create({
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
            productionMode: production.productionMode,
            sourceFootageId: production.sourceFootageId,
            scenes: {
              create: (dto.scenes ?? []).map((scene, index) => ({
                sceneOrder: scene.sceneOrder ?? index + 1,
                duration: scene.duration ?? 0,
                narration: scene.narration ?? '',
                visualDescription: scene.visualDescription ?? '',
                imagePromptEn: scene.imagePromptEn ?? '',
                screenText: scene.screenText ?? '',
                transition: scene.transition ?? '',
              })),
            },
          },
          include: scriptDetailInclude,
        })
        if (ideaId) await syncIdeaAfterScriptCreated(tx, userId, ideaId)
        return row
      })
      return mapScriptRow(created)
    } catch (error) {
      rethrowUnique(error, 'sceneOrder already exists on this script.')
    }
  }

  async update(userId: string, id: string, dto: UpdateScriptDto) {
    const current = await this.get(userId, id)
    if (dto.status === ScriptStatus.PUBLISHED) {
      throw new BadRequestException('Dùng "Đánh dấu đã đăng" thay vì đổi trạng thái trực tiếp.')
    }
    const ideaId = dto.ideaId === undefined ? undefined : await this.ownedIdeaId(userId, dto.ideaId)
    const nextMode = dto.productionMode ?? current.productionMode
    const production = await this.resolveProductionFields(userId, {
      productionMode: nextMode,
      sourceFootageId:
        dto.sourceFootageId !== undefined
          ? dto.sourceFootageId
          : nextMode === ScriptProductionMode.FROM_FOOTAGE
            ? current.sourceFootageId
            : null,
    })
    const updated = await this.prisma.script.update({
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
        ...(dto.productionMode != null || dto.sourceFootageId !== undefined
          ? { productionMode: production.productionMode, sourceFootageId: production.sourceFootageId }
          : {}),
      },
      include: scriptDetailInclude,
    })
    const mapped = mapScriptRow(updated)
    const [withPublish] = await attachScriptPublishInfo(this.prisma, userId, [mapped])
    return withPublish
  }

  async markPublished(userId: string, id: string, dto: MarkScriptPublishedDto) {
    const row = await this.prisma.script.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const postUrl = normalizeTiktokUrl(dto.tiktokUrl)
    const publishedAt = await this.resolveMarkPublishedAt(userId, id, row.status, dto.publishedAt)

    if (row.status === ScriptStatus.PUBLISHED) {
      await this.prisma.$transaction(async (tx) => {
        await this.upsertTikTokPublishPostTx(tx, userId, id, row.title, publishedAt, postUrl)
        if (row.ideaId) await syncIdeaAfterMarkPublished(tx, userId, row.ideaId)
      })
      return this.get(userId, id)
    }
    if (row.status !== ScriptStatus.APPROVED) {
      throw new BadRequestException('Chỉ kịch bản đã duyệt mới được đánh dấu đã đăng.')
    }
    await assertScriptReadyVideoForMarkPublished(this.prisma, userId, id, row.status)

    await this.prisma.$transaction(async (tx) => {
      await this.upsertTikTokPublishPostTx(tx, userId, id, row.title, publishedAt, postUrl)
      await tx.script.update({ where: { id }, data: { status: ScriptStatus.PUBLISHED } })
      if (row.ideaId) await syncIdeaAfterMarkPublished(tx, userId, row.ideaId)
    })
    return this.get(userId, id)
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
        include: sceneRowInclude,
        orderBy: { sceneOrder: 'asc' as const },
        skip,
        take,
      }),
      this.prisma.scriptScene.count({ where }),
    ])
    return paginated(data.map(mapSceneRow), total, page, limit)
  }

  async getScene(userId: string, scriptId: string, sceneId: string) {
    await this.get(userId, scriptId)
    const row = await this.prisma.scriptScene.findFirst({
      where: { id: sceneId, scriptId },
      include: sceneRowInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy cảnh.')
    return mapSceneRow(row)
  }

  async uploadSceneImage(
    userId: string,
    scriptId: string,
    sceneId: string,
    file: import('../image-generation/scene-image-upload').UploadedSceneImage,
  ) {
    await this.generatedImages.uploadForScene(userId, scriptId, sceneId, file)
    return this.getScene(userId, scriptId, sceneId)
  }

  async generateSceneImage(userId: string, scriptId: string, sceneId: string, provider?: string) {
    await this.generatedImages.generateForScene(userId, scriptId, sceneId, provider)
    return this.getScene(userId, scriptId, sceneId)
  }

  async listGeneratedImages(userId: string, scriptId: string) {
    await this.get(userId, scriptId)
    const rows = await this.prisma.generatedImageAsset.findMany({
      where: { userId, scriptId, sceneId: null },
      orderBy: [{ createdAt: 'desc' }],
      select: generatedImageEmbed.select,
    })
    return rows.map((row) => withImagePreviewUrl(row))
  }

  async listSceneGeneratedImages(userId: string, scriptId: string, sceneId: string) {
    return this.generatedImages.listForScene(userId, scriptId, sceneId)
  }

  async deleteSceneGeneratedImage(userId: string, scriptId: string, sceneId: string, imageId: string) {
    return this.generatedImages.deleteFromScene(userId, scriptId, sceneId, imageId)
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
          imagePromptEn: dto.imagePromptEn ?? '',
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
    const { footageAssetId, generatedImageAssetId, ...fields } = dto
    const data: Prisma.ScriptSceneUpdateInput = { ...fields }
    if (footageAssetId !== undefined) {
      if (footageAssetId === null) {
        data.footage = { disconnect: true }
      } else {
        await this.footage.getOwned(userId, footageAssetId)
        data.footage = { connect: { id: footageAssetId } }
      }
    }
    if (generatedImageAssetId !== undefined) {
      if (generatedImageAssetId === null) {
        data.generatedImage = { disconnect: true }
      } else {
        await this.generatedImages.assertAssetSelectableByScene(userId, scriptId, sceneId, generatedImageAssetId)
        try {
          await fs.access(generatedImageFile(userId, generatedImageAssetId, 'image.png'))
        } catch {
          throw new BadRequestException('File ảnh đã chọn không còn trên đĩa.')
        }
        data.generatedImage = { connect: { id: generatedImageAssetId } }
      }
    }
    return this.prisma.scriptScene.update({
      where: { id: sceneId },
      data,
      include: sceneRowInclude,
    }).then(mapSceneRow)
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
    let pillar: string | undefined
    let extra: string | undefined
    let ideaContext: ReturnType<typeof buildIdeaContextFromRow> | undefined
    if (ideaId) {
      const idea = await this.prisma.idea.findFirst({ where: { id: ideaId, userId } })
      if (!idea) throw new BadRequestException('Idea does not belong to the current user.')
      topic = topicRaw || idea.title
      category = idea.category
      pillar = resolveContentPillarForIdea({ category: idea.category, notes: idea.notes })
      ideaContext = buildIdeaContextFromRow(idea, topicRaw || undefined)
      const angleTail =
        idea.contentAngle?.trim().includes('\n') ? idea.contentAngle.trim().split(/\r?\n/).slice(1).join('\n') : ''
      extra = [angleTail, stripIdeaMetadataFromNotes(idea.notes ?? '')]
        .filter((line) => line && line.trim().length > 0)
        .join('\n')
    }

    const durationMode = dto.targetDurationSec != null ? 'manual' : 'auto'
    const plan = resolveDraftPlan({
      targetDurationSec: dto.targetDurationSec ?? DEFAULT_TARGET_DURATION_SEC,
      maxScenes: dto.maxScenes,
      visualStyle: dto.visualStyle,
      category,
      pillar,
    })

    if (this.generating.has(userId)) {
      throw new ConflictException('Đang tạo bản nháp. Đợi xong rồi thử lại.')
    }
    this.generating.add(userId)
    try {
      let raw: unknown
      const llmStarted = Date.now()
      try {
        raw = await this.llm.generateDraft({
          topic,
          category,
          pillar,
          extra: extra || undefined,
          ideaContext,
          targetDurationSec: plan.targetDurationSec,
          maxScenes: plan.maxScenes,
          visualStyle: plan.visualStyle,
          targetSceneCount: plan.targetSceneCount,
          durationMode,
        })
      } catch (error) {
        const log = buildLlmFailureLog(error, Date.now() - llmStarted, 'draft')
        this.logger.warn(JSON.stringify(log))
        throw mapLlmErrorToHttpException(error, 'draft')
      }

      let draft: LlmDraft
      try {
        draft = parseScriptDraft(raw, { plan, durationMode })
      } catch (error) {
        this.logger.warn(JSON.stringify(buildDraftValidationFailureLog(error)))
        throw new BadRequestException(error instanceof Error ? error.message : 'Bản nháp AI không hợp lệ.')
      }

      return await this.persistGeneratedDraft(userId, ideaId, draft, plan, durationMode)
    } finally {
      this.generating.delete(userId)
    }
  }

  private async persistGeneratedDraft(
    userId: string,
    ideaId: string | null,
    draft: LlmDraft,
    plan: ReturnType<typeof resolveDraftPlan>,
    durationMode: 'auto' | 'manual',
  ) {
    const timelineSec = Math.round(estimateDraftTimelineSeconds(draft.scenes))
    const durationLabel =
      durationMode === 'auto' ? `Thời lượng auto ~${timelineSec}s` : `Mục tiêu ~${plan.targetDurationSec}s`
    const estimatedDuration = estimateDraftDurationSeconds(
      draft,
      durationMode === 'auto' ? timelineSec : plan.targetDurationSec,
    )
    const sceneCount = draft.scenes.length
    const hashtags = draft.hashtags.map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.script.create({
        data: {
          userId,
          ideaId,
          title: draft.title,
          hook: draft.hook,
          introduction: draft.sharedVisualContext
            ? `${AI_DRAFT_NOTE}\n\n${formatVisualBibleBlock(draft.sharedVisualContext)}\nPhong cách hình: ${plan.visualStyle} · ${durationLabel}, ${draft.scenes.length} cảnh.`
            : `${AI_DRAFT_NOTE}\nPhong cách hình: ${plan.visualStyle} · ${durationLabel}.`,
          mainContent: draft.scenes.map((scene) => scene.narration).join('\n\n'),
          conclusion: draft.cta,
          caption: draft.caption,
          hashtags,
          estimatedDuration,
          voiceStyle: DEFAULT_TTS_VOICE,
          status: ScriptStatus.DRAFT,
          productionMode: ScriptProductionMode.AI_GENERATED,
          sourceFootageId: null,
          scenes: {
            create: draft.scenes.map((scene, index) => ({
              sceneOrder: index + 1,
              duration: Math.max(
                1,
                scene.durationSeconds ?? Math.max(1, Math.round(estimatedDuration / sceneCount)),
              ),
              narration: scene.narration,
              visualDescription: scene.visualDescription,
              imagePromptEn: scene.imagePromptEn ?? '',
              screenText: scene.screenText ?? '',
              transition: '',
            })),
          },
        },
        include: scriptDetailInclude,
      })
      if (ideaId) await syncIdeaAfterScriptCreated(tx, userId, ideaId)
      if (process.env.FAKE_LLM_FAIL === 'persist') {
        throw new Error('forced persist failure')
      }
      return mapScriptRow(created)
    })
  }

  private async resolveProductionFields(
    userId: string,
    input: { productionMode?: ScriptProductionMode; sourceFootageId?: string | null },
  ) {
    const productionMode = input.productionMode ?? ScriptProductionMode.AI_GENERATED
    const sourceFootageId = input.sourceFootageId ?? null
    if (productionMode === ScriptProductionMode.FROM_FOOTAGE) {
      if (!sourceFootageId) {
        throw new BadRequestException('Chế độ từ tư liệu cần chọn clip nguồn.')
      }
      await this.footage.getOwned(userId, sourceFootageId)
      return { productionMode, sourceFootageId }
    }
    if (sourceFootageId) {
      throw new BadRequestException('Chế độ AI tự tạo không gắn clip nguồn.')
    }
    return { productionMode, sourceFootageId: null }
  }

  private async resolveMarkPublishedAt(
    userId: string,
    scriptId: string,
    status: ScriptStatus,
    iso?: string,
  ): Promise<Date> {
    if (status === ScriptStatus.PUBLISHED && (iso == null || iso === '')) {
      const existing = await this.prisma.contentPost.findFirst({
        where: {
          userId,
          scriptId,
          platform: 'TIKTOK',
          status: PostStatus.PUBLISHED,
        },
        orderBy: { updatedAt: 'desc' },
        select: { publishedAt: true },
      })
      if (existing?.publishedAt) return existing.publishedAt
    }
    return parsePublishedAt(iso)
  }

  private async upsertTikTokPublishPost(
    userId: string,
    scriptId: string,
    title: string,
    publishedAt: Date,
    postUrl: string,
  ) {
    await this.prisma.$transaction((tx) =>
      this.upsertTikTokPublishPostTx(tx, userId, scriptId, title, publishedAt, postUrl),
    )
  }

  private async upsertTikTokPublishPostTx(
    tx: Prisma.TransactionClient,
    userId: string,
    scriptId: string,
    title: string,
    publishedAt: Date,
    postUrl: string,
  ) {
    const existing = await tx.contentPost.findFirst({
      where: {
        userId,
        scriptId,
        platform: 'TIKTOK',
        status: PostStatus.PUBLISHED,
      },
      orderBy: { updatedAt: 'desc' },
    })
    if (existing) {
      await tx.contentPost.update({
        where: { id: existing.id },
        data: { publishedAt, postUrl, title: title.trim() },
      })
      return
    }
    await tx.contentPost.create({
      data: {
        userId,
        scriptId,
        title: title.trim(),
        platform: 'TIKTOK',
        status: PostStatus.PUBLISHED,
        publishedAt,
        postUrl,
      },
    })
  }

  private async attachVideoCounts<T extends { id: string }>(userId: string, rows: T[]) {
    if (rows.length === 0) return rows
    const scriptIds = rows.map((row) => row.id)
    const jobs = await this.prisma.videoJob.findMany({
      where: {
        userId,
        scriptId: { in: scriptIds },
        status: COMPLETED_VIDEO_STATUS,
      },
      select: { id: true, scriptId: true },
      orderBy: { createdAt: 'desc' },
    })
    const byScript = new Map<string, string[]>()
    for (const job of jobs) {
      if (!job.scriptId) continue
      const bucket = byScript.get(job.scriptId) ?? []
      bucket.push(job.id)
      byScript.set(job.scriptId, bucket)
    }
    return rows.map((row) => {
      const linked = byScript.get(row.id) ?? []
      const videoCount = linked.length
      return {
        ...row,
        videoCount,
        linkedVideoId: videoCount === 1 ? linked[0]! : null,
      }
    })
  }

  private async ownedIdeaId(userId: string, ideaId?: string | null) {
    if (ideaId == null || ideaId === '') return null
    const idea = await this.prisma.idea.findFirst({ where: { id: ideaId, userId } })
    if (!idea) throw new BadRequestException('Idea does not belong to the current user.')
    return idea.id
  }
}

function mapSceneRow<T extends { generatedImage?: Parameters<typeof withImagePreviewUrl>[0] }>(row: T) {
  return {
    ...row,
    generatedImage: withImagePreviewUrl(row.generatedImage),
  }
}

function mapScriptRow<
  T extends {
    id: string
    scenes?: { generatedImage?: Parameters<typeof withImagePreviewUrl>[0] }[]
  },
>(row: T) {
  const withScenes = row.scenes
    ? { ...row, scenes: row.scenes.map((scene) => mapSceneRow(scene)) }
    : row
  return presentScriptTiktokCover(withScenes)
}
