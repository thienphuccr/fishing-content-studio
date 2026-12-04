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
import { isPrismaUniqueViolation, rethrowUnique } from '../../common/prisma-errors'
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
import {
  buildDraftPipelineFailureLog,
  buildDraftPipelineSuccessLog,
} from '../llm/llm-draft-validation'
import { runDraftPipelineFromOptions } from '../llm/llm-schema'
import { buildLlmFailureLog, mapLlmErrorToHttpException } from '../llm/llm-error'
import { buildIdeaContextFromRow } from '../llm/llm-idea-script-context'
import { estimateDraftDurationSeconds } from '../llm/llm-schema'
import {
  DEFAULT_TARGET_DURATION_SEC,
  embedEnvironmentPlan,
  estimateDraftTimelineSeconds,
  planVisualEnvironment,
  readEnvironmentPlan,
  resolveContentPillarForIdea,
  resolveDraftPlan,
  stripEnvironmentPlan,
  stripIdeaMetadataFromNotes,
  assessOfficialProductionExport,
  buildOfficialProductionPack,
  embedProductionLock,
  parseEpisodeNumberFromTitle,
  parseLabEpisodeFromNotes,
  resolveProductionEpisodeNumber,
  readProductionLock,
  resolveCharacterProfileLock,
  runProductionPreflight,
  type ProductionLockV1,
  detectProductionLockDrift,
} from '@fcs/shared'
import {
  buildEnvironmentPlanInput,
  countPromptsSynced,
  deriveEnvironmentApplyStatus,
  detectVisualBibleEnvironmentConflict,
  persistEnvironmentPlanAndSyncPrompts,
  readEnvironmentApplyError,
  safeAutoApplyEnvironmentPlan,
  scenePromptSyncedWithPlan,
  sceneSkipsImagePromptEnvironmentSync,
} from './environment-plan-apply'
import {
  createScriptFromAiDraftInTx,
  replaceScriptFromAiDraftInTx,
  scriptDetailInclude,
} from './script-ai-draft-persist'
import { generateTikTokCaptionWithGuard } from '../llm/llm-tiktok-caption'
import { LLM_ADAPTER, type LlmAdapter, type LlmDraft } from '../llm/llm.types'
import { DEFAULT_TTS_VOICE } from '../tts/tts.types'
import { syncIdeaAfterMarkPublished, syncIdeaAfterScriptCreated } from '../ideas/idea-status-sync'
import { CreateScriptDto, CreateScriptSceneDto } from './dto/create-script.dto'
import { GenerateDraftDto } from './dto/generate-draft.dto'
import { SCRIPT_SORT_FIELDS, QueryScriptDto } from './dto/query-script.dto'
import { ReorderScenesDto } from './dto/reorder-scenes.dto'
import { UpdateSceneDto } from './dto/update-scene.dto'
import { SaveEnvironmentPlanDto } from './dto/save-environment-plan.dto'
import { UpdateScriptDto } from './dto/update-script.dto'
import { MarkScriptPublishedDto } from './dto/mark-script-published.dto'
import { mergeIntroductionBodyPreserveMetadata } from './script-introduction-update'
import {
  assertSingleScriptPlatformPost,
  attachScriptPlatformSummaries,
  attachScriptPublishInfo,
  findScriptPlatformPosts,
  normalizeTiktokUrl,
  parsePublishedAt,
} from './script-publish'
import { assertScriptReadyVideoForMarkPublished, scriptHasReadyVideoFile } from './script-publish-video'
import { presentScriptTiktokCover } from './script-tiktok-cover'
import { DraftRecoveryService } from './draft-recovery.service'
import {
  isCaptionMetadataPipelineError,
  userFacingGenerateDraftFailure,
} from './generate-draft-user-message'
import { readFailureFromError, throwDraftRecoveryHttpError } from './draft-recovery.errors'

const DRAFT_CAPTION_REGEN_MAX = 1
import { DraftPipelineError } from '../llm/llm-draft-pipeline'
import type { DraftPlan } from '@fcs/shared'

const footageEmbed = {
  select: {
    id: true,
    originalName: true,
    storedName: true,
    durationMs: true,
    format: true,
    width: true,
    height: true,
    sizeBytes: true,
    hasAudioStream: true,
    audioMetaProbed: true,
  },
} as const

const sceneRowInclude = { footage: footageEmbed, generatedImage: generatedImageEmbed } as const

const environmentPlanScenesInclude = {
  scenes: { orderBy: { sceneOrder: 'asc' as const }, include: { footage: footageEmbed } },
} as const

const sceneInclude = {
  scenes: { orderBy: { sceneOrder: 'asc' as const }, include: sceneRowInclude },
}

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
    private readonly draftRecovery: DraftRecoveryService,
  ) {}

  async list(userId: string, query: QueryScriptDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.ScriptWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.ideaId ? { ideaId: query.ideaId } : {}),
      ...(query.publishPlatform
        ? {
            posts: {
              some: {
                platform: query.publishPlatform,
                ...(query.publishPostStatus ? { status: query.publishPostStatus } : {}),
              },
            },
          }
        : query.publishPostStatus
          ? { posts: { some: { status: query.publishPostStatus } } }
          : {}),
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
        orderBy: orderByField(query.sort, SCRIPT_SORT_FIELDS, 'createdAt', query.order),
        skip,
        take,
      }),
      this.prisma.script.count({ where }),
    ])
    const mapped = data.map(mapScriptRow)
    const enriched = await this.attachVideoCounts(userId, mapped)
    const withPublish = await attachScriptPublishInfo(this.prisma, userId, enriched)
    const withPlatforms = await attachScriptPlatformSummaries(this.prisma, userId, withPublish)
    return paginated(withPlatforms, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: scriptDetailInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    await this.ensureScenesFootageAudioMeta(userId, row.scenes)
    const refreshed = await this.prisma.script.findFirst({
      where: { id, userId },
      include: scriptDetailInclude,
    })
    if (!refreshed) throw new NotFoundException('Không tìm thấy kịch bản.')
    const [enriched] = await this.attachVideoCounts(userId, [mapScriptRow(refreshed)])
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
    const prevStatus = current.status
    const introduction =
      dto.introductionBody !== undefined
        ? mergeIntroductionBodyPreserveMetadata(current.introduction, dto.introductionBody)
        : dto.introduction != null
          ? dto.introduction
          : undefined
    const updated = await this.prisma.script.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title.trim() } : {}),
        ...(ideaId !== undefined ? { ideaId } : {}),
        ...(dto.hook != null ? { hook: dto.hook } : {}),
        ...(introduction !== undefined ? { introduction } : {}),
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
    if (dto.status === ScriptStatus.APPROVED && prevStatus !== ScriptStatus.APPROVED) {
      await this.ensureProductionLock(userId, id)
    }
    const refreshed =
      dto.status === ScriptStatus.APPROVED && prevStatus !== ScriptStatus.APPROVED
        ? await this.prisma.script.findFirst({
            where: { id, userId },
            include: scriptDetailInclude,
          })
        : updated
    const mapped = mapScriptRow(refreshed ?? updated)
    const [withPublish] = await attachScriptPublishInfo(this.prisma, userId, [mapped])
    return withPublish
  }

  async regenerateTikTokCaption(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: {
        scenes: { orderBy: { sceneOrder: 'asc' } },
        idea: { select: { notes: true } },
      },
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const episodeNumber =
      (row.idea?.notes ? parseLabEpisodeFromNotes(row.idea.notes) : undefined) ??
      parseEpisodeNumberFromTitle(row.title)
    const script = {
      title: row.title,
      hook: row.hook,
      narrations: row.scenes.map((s) => s.narration),
      episodeNumber,
    }
    const result = await generateTikTokCaptionWithGuard(this.llm, script)
    return {
      caption: result.caption,
      hashtags: result.hashtags,
      meta: { source: result.source, warning: result.warning ?? null },
    }
  }

  private async recentPrimaryEnvironments(userId: string, excludeId: string) {
    const recent = await this.prisma.script.findMany({
      where: { userId, NOT: { id: excludeId } },
      orderBy: { updatedAt: 'desc' },
      take: 8,
      select: { introduction: true },
    })
    return recent
      .map((item) => readEnvironmentPlan(item.introduction)?.primaryEnvironment)
      .filter((value): value is string => Boolean(value))
  }

  private scriptRowForEnvironment(row: {
    id: string
    title: string
    hook: string
    introduction: string
    scenes: Array<{
      id: string
      sceneOrder: number
      duration: number
      narration: string
      visualDescription: string
      imagePromptEn: string
      renderMediaKind?: 'IMAGE' | 'VIDEO'
      generatedImageAssetId?: string | null
      footageAssetId?: string | null
      footage?: { id: string; durationMs?: number } | null
    }>
  }) {
    return {
      id: row.id,
      title: row.title,
      hook: row.hook,
      introduction: row.introduction,
      scenes: row.scenes.map((scene) => ({
        id: scene.id,
        sceneOrder: scene.sceneOrder,
        duration: scene.duration,
        narration: scene.narration,
        visualDescription: scene.visualDescription,
        imagePromptEn: scene.imagePromptEn,
        renderMediaKind: scene.renderMediaKind,
        generatedImageAssetId: scene.generatedImageAssetId,
        footageAssetId: scene.footageAssetId,
        footage: scene.footage,
      })),
    }
  }

  private buildEnvironmentPlanView(
    row: Parameters<ScriptsService['scriptRowForEnvironment']>[0],
    recentPrimaryEnvironments: string[],
  ) {
    const stored = readEnvironmentPlan(row.introduction)
    const scriptRow = this.scriptRowForEnvironment(row)
    const input = buildEnvironmentPlanInput(scriptRow, recentPrimaryEnvironments)
    const livePlan = planVisualEnvironment(input)
    const appliedPlan = stored ?? livePlan
    const promptCounts = countPromptsSynced(scriptRow.scenes, appliedPlan)
    const promptsInSync =
      promptCounts.total === 0 ? Boolean(stored) : promptCounts.synced === promptCounts.total
    const applyError = readEnvironmentApplyError(row.introduction)
    const visualBibleConflict = detectVisualBibleEnvironmentConflict(row.introduction, appliedPlan)
    const applyStatus = deriveEnvironmentApplyStatus({
      stored: Boolean(stored),
      promptsSynced: promptsInSync,
      conflict: visualBibleConflict,
      confidence: appliedPlan.confidence,
      lastError: applyError,
    })
    const displayPlan = {
      ...appliedPlan,
      environmentReason:
        applyError != null
          ? appliedPlan.environmentReason
          : stored && appliedPlan.environmentMode === 'AUTO'
            ? 'AI đã chọn, lưu và đồng bộ vào prompt ảnh khi tạo kịch bản (không cần bấm Lưu).'
            : appliedPlan.environmentReason,
    }
    const sceneRows = row.scenes.map((scene) => {
      const assignment = appliedPlan.sceneEnvironmentAssignments.find((a) => a.sceneOrder === scene.sceneOrder)
      const sceneForEnv: Parameters<typeof sceneSkipsImagePromptEnvironmentSync>[0] = {
        id: scene.id,
        sceneOrder: scene.sceneOrder,
        duration: scene.duration,
        narration: scene.narration,
        visualDescription: scene.visualDescription,
        imagePromptEn: scene.imagePromptEn,
        renderMediaKind: scene.renderMediaKind,
        generatedImageAssetId: scene.generatedImageAssetId,
        footageAssetId: scene.footageAssetId,
        footage: scene.footage,
      }
      const usesVideoFootage = sceneSkipsImagePromptEnvironmentSync(sceneForEnv)
      return {
        sceneOrder: scene.sceneOrder,
        renderMediaKind: scene.renderMediaKind ?? 'IMAGE',
        usesVideoFootage,
        narrationPreview: scene.narration.trim().slice(0, 72),
        environment: assignment?.environment ?? appliedPlan.primaryEnvironment,
        kind: assignment?.kind ?? 'primary',
        promptSynced: usesVideoFootage
          ? true
          : scenePromptSyncedWithPlan(scene.imagePromptEn, appliedPlan, scene.sceneOrder),
        hasSelectedImage: Boolean(scene.generatedImageAssetId),
      }
    })
    const warnings = appliedPlan.warnings.filter(
      (w) => !/VISUAL_BIBLE|Chưa có lịch sử/.test(w),
    )
    if (visualBibleConflict) warnings.push(visualBibleConflict)
    return {
      plan: displayPlan,
      livePlan: stored ? livePlan : null,
      stored: Boolean(stored),
      applyStatus,
      applyError,
      promptsInSync,
      promptsSyncedCount: promptCounts.synced,
      promptsTotal: promptCounts.total,
      hasSelectedImages: row.scenes.some((scene) => Boolean(scene.generatedImageAssetId)),
      visualBibleConflict,
      warnings,
      sceneRows,
    }
  }

  async getEnvironmentPlan(userId: string, id: string) {
    let row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: environmentPlanScenesInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const recentPrimaryEnvironments = await this.recentPrimaryEnvironments(userId, id)
    const stored = readEnvironmentPlan(row.introduction)
    const applyError = readEnvironmentApplyError(row.introduction)
    const manualLocked = stored?.environmentMode === 'MANUAL'
    if (!stored && !manualLocked && !applyError) {
      await this.prisma.$transaction(async (tx) => {
        await safeAutoApplyEnvironmentPlan(tx, this.scriptRowForEnvironment(row!), recentPrimaryEnvironments)
      })
      row = await this.prisma.script.findFirst({
        where: { id, userId },
        include: environmentPlanScenesInclude,
      })
      if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    }
    return this.buildEnvironmentPlanView(row, recentPrimaryEnvironments)
  }

  private productionQaInput(
    row: {
      id: string
      title: string
      introduction: string
      scenes: Array<{
        sceneOrder: number
        narration: string
        screenText: string
        visualDescription: string
        imagePromptEn: string
        duration: number
        generatedImageAssetId?: string | null
      }>
    },
    labEpisode?: number | null,
  ) {
    return {
      id: row.id,
      title: row.title,
      introduction: row.introduction,
      episodeNumber: resolveProductionEpisodeNumber(labEpisode, row.title),
      scenes: row.scenes.map((s) => ({
        sceneOrder: s.sceneOrder,
        narration: s.narration,
        screenText: s.screenText,
        visualDescription: s.visualDescription,
        imagePromptEn: s.imagePromptEn,
        duration: s.duration,
        generatedImageAssetId: s.generatedImageAssetId,
      })),
    }
  }

  async getProductionPreflight(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: {
        scenes: { orderBy: { sceneOrder: 'asc' } },
        idea: { select: { notes: true } },
      },
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const labEpisode = row.idea?.notes ? parseLabEpisodeFromNotes(row.idea.notes) : undefined
    return runProductionPreflight(this.productionQaInput(row, labEpisode))
  }

  async getProductionPack(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: {
        scenes: { orderBy: { sceneOrder: 'asc' } },
        idea: { select: { notes: true } },
      },
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const labEpisode = row.idea?.notes ? parseLabEpisodeFromNotes(row.idea.notes) : undefined
    const episode = resolveProductionEpisodeNumber(labEpisode, row.title)
    const input = {
      ...this.productionQaInput(row, labEpisode),
      hook: row.hook ?? undefined,
      caption: row.caption ?? undefined,
      hashtags: row.hashtags ?? undefined,
    }
    const { assessment, response } = buildOfficialProductionPack(input, {
      episodeNumber: episode,
      hasTiktokCover: Boolean(row.tiktokCoverStoredName),
    })
    if (!response) {
      if (assessment.code === 'DRIFT') {
        throw new ConflictException(assessment.message)
      }
      throw new BadRequestException(assessment.message ?? 'Không xuất được Production Pack.')
    }
    return response
  }

  private assertProductionLockAligned(introduction: string, scenes: Array<ProductionLockV1['scenes'][number]>) {
    const lock = readProductionLock(introduction)
    if (!lock) return
    const drift = detectProductionLockDrift(lock, scenes)
    if (drift.length > 0) {
      throw new ConflictException(
        'Đã khóa bản sản xuất nhưng nội dung sản xuất thay đổi — khóa lại (phiên bản mới) trước khi tạo ảnh hoặc xuất prompt.',
      )
    }
  }

  async lockProductionPack(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: {
        scenes: { orderBy: { sceneOrder: 'asc' } },
        idea: { select: { notes: true } },
      },
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const labEpisode = row.idea?.notes ? parseLabEpisodeFromNotes(row.idea.notes) : undefined
    const preLock = runProductionPreflight(this.productionQaInput(row, labEpisode))
    if (!preLock.readyForProduction) {
      throw new BadRequestException(
        `Không thể khóa: ${preLock.blockerCount} BLOCKER. Sửa lỗi trước khi khóa bản sản xuất.`,
      )
    }
    const prev = readProductionLock(row.introduction)
    const slices = row.scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      narration: s.narration,
    }))
    const charLock = resolveCharacterProfileLock(row.introduction, slices)
    const plan = readEnvironmentPlan(row.introduction)
    const lock: ProductionLockV1 = {
      version: (prev?.version ?? 0) + 1,
      lockedAt: new Date().toISOString(),
      scriptTitle: row.title,
      primaryEnvironment: plan?.primaryEnvironment,
      characterLockSummary: charLock.summaryLines,
      scenes: row.scenes.map((s) => ({
        sceneOrder: s.sceneOrder,
        narration: s.narration,
        screenText: s.screenText,
        visualDescription: s.visualDescription,
        imagePromptEn: s.imagePromptEn,
        duration: s.duration,
      })),
    }
    await this.prisma.script.update({
      where: { id },
      data: { introduction: embedProductionLock(row.introduction, lock) },
    })
    const refreshed = await this.prisma.script.findFirst({
      where: { id, userId },
      include: { scenes: { orderBy: { sceneOrder: 'asc' } } },
    })
    if (!refreshed) throw new NotFoundException('Không tìm thấy kịch bản.')
    return {
      lock,
      report: runProductionPreflight(this.productionQaInput(refreshed)),
    }
  }

  /** Tự khóa khi đã APPROVED và hết BLOCKER; không khóa drift hoặc chưa duyệt. */
  async ensureProductionLock(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: { scenes: { orderBy: { sceneOrder: 'asc' } } },
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    if (row.status !== ScriptStatus.APPROVED) {
      return { action: 'skipped' as const, reason: 'not_approved' }
    }
    const input = this.productionQaInput(row)
    const assessment = assessOfficialProductionExport(input)
    if (assessment.code === 'DRIFT') {
      return { action: 'skipped' as const, reason: 'drift', message: assessment.message }
    }
    if (assessment.allowed && assessment.lock) {
      return {
        action: 'already_locked' as const,
        lockVersion: assessment.lock.version,
        lockedAt: assessment.lock.lockedAt,
      }
    }
    if (assessment.code === 'BLOCKER' || !assessment.report?.readyForProduction) {
      return {
        action: 'blocked' as const,
        blockers: assessment.report?.blockerCount ?? 0,
        message: assessment.message,
      }
    }
    if (assessment.code === 'NO_LOCK') {
      const locked = await this.lockProductionPack(userId, id)
      return {
        action: 'locked' as const,
        lockVersion: locked.lock.version,
        lockedAt: locked.lock.lockedAt,
      }
    }
    return { action: 'skipped' as const, reason: 'unknown' }
  }

  async retryAutoEnvironmentPlan(userId: string, id: string) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: environmentPlanScenesInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const recentPrimaryEnvironments = await this.recentPrimaryEnvironments(userId, id)
    await this.prisma.$transaction(async (tx) => {
      const result = await safeAutoApplyEnvironmentPlan(
        tx,
        this.scriptRowForEnvironment(row),
        recentPrimaryEnvironments,
        { forceAuto: true },
      )
      if (!result.ok) {
        throw new BadRequestException(result.error)
      }
    })
    const refreshed = await this.prisma.script.findFirst({
      where: { id, userId },
      include: environmentPlanScenesInclude,
    })
    if (!refreshed) throw new NotFoundException('Không tìm thấy kịch bản.')
    return this.buildEnvironmentPlanView(refreshed, recentPrimaryEnvironments)
  }

  async saveEnvironmentPlan(userId: string, id: string, dto: SaveEnvironmentPlanDto) {
    const row = await this.prisma.script.findFirst({
      where: { id, userId },
      include: environmentPlanScenesInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    const hasSelectedImages = row.scenes.some((scene) => Boolean(scene.generatedImageAssetId))
    if (dto.applyPrompts && hasSelectedImages && !dto.confirmImpact) {
      throw new BadRequestException(
        'Đã có ảnh được chọn. Xác nhận để chỉ cập nhật prompt — không xóa hoặc ghi đè ảnh.',
      )
    }
    const scriptRow = this.scriptRowForEnvironment(row)
    const manual =
      dto.mode === 'MANUAL'
        ? {
            primaryEnvironment: dto.primaryEnvironment?.trim() || 'Bối cảnh tùy chỉnh',
            environmentDescription: dto.environmentDescription,
          }
        : undefined
    const plan = planVisualEnvironment(buildEnvironmentPlanInput(scriptRow, [], manual))
    const conflict = detectVisualBibleEnvironmentConflict(row.introduction, plan)
    let promptsUpdated = 0
    await this.prisma.$transaction(async (tx) => {
      if (dto.applyPrompts) {
        const result = await persistEnvironmentPlanAndSyncPrompts(tx, scriptRow, plan)
        promptsUpdated = result.promptsUpdated
      } else {
        await tx.script.update({
          where: { id },
          data: { introduction: embedEnvironmentPlan(stripEnvironmentPlan(row.introduction), plan) },
        })
      }
    })
    const recentPrimaryEnvironments = await this.recentPrimaryEnvironments(userId, id)
    const refreshed = await this.prisma.script.findFirst({
      where: { id, userId },
      include: environmentPlanScenesInclude,
    })
    if (!refreshed) throw new NotFoundException('Không tìm thấy kịch bản.')
    return {
      ...this.buildEnvironmentPlanView(refreshed, recentPrimaryEnvironments),
      promptsUpdated,
      imagesPreserved: true,
      visualBiblePreserved: true,
      visualBibleConflict: conflict,
    }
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
    const script = await this.prisma.script.findFirst({
      where: { id: scriptId, userId },
      include: { scenes: { orderBy: { sceneOrder: 'asc' } } },
    })
    if (!script) throw new NotFoundException('Không tìm thấy kịch bản.')
    this.assertProductionLockAligned(
      script.introduction,
      script.scenes.map((s) => ({
        sceneOrder: s.sceneOrder,
        narration: s.narration,
        screenText: s.screenText,
        visualDescription: s.visualDescription,
        imagePromptEn: s.imagePromptEn,
        duration: s.duration,
      })),
    )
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
    const { footageAssetId, generatedImageAssetId, renderMediaKind, keepFootageAudio, footageAudioVolumePercent, ...fields } =
      dto
    const data: Prisma.ScriptSceneUpdateInput = { ...fields }
    if (keepFootageAudio !== undefined) data.keepFootageAudio = keepFootageAudio
    if (footageAudioVolumePercent !== undefined) data.footageAudioVolumePercent = footageAudioVolumePercent
    if (renderMediaKind !== undefined) {
      data.renderMediaKind = renderMediaKind
    }
    if (footageAssetId !== undefined) {
      if (footageAssetId === null) {
        data.footage = { disconnect: true }
      } else {
        await this.footage.getOwned(userId, footageAssetId)
        await this.footage.ensureAudioMetaProbed(userId, footageAssetId).catch(() => undefined)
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
    const updated = await this.prisma.scriptScene.update({
      where: { id: sceneId },
      data,
      include: sceneRowInclude,
    })
    return mapSceneRow(updated)
  }

  async uploadSceneFootage(userId: string, scriptId: string, sceneId: string, clip: import('../footage/clip-upload').UploadedClip | undefined) {
    await this.getScene(userId, scriptId, sceneId)
    const footage = await this.footage.createFromUpload(userId, clip)
    return this.updateScene(userId, scriptId, sceneId, {
      footageAssetId: footage.id,
      renderMediaKind: 'VIDEO',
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
    let pillar: string | undefined
    let extra: string | undefined
    let ideaContext: ReturnType<typeof buildIdeaContextFromRow> | undefined
    let labEpisode: number | undefined
    if (ideaId) {
      const idea = await this.prisma.idea.findFirst({ where: { id: ideaId, userId } })
      if (!idea) throw new BadRequestException('Idea does not belong to the current user.')
      topic = topicRaw || idea.title
      labEpisode = parseLabEpisodeFromNotes(idea.notes ?? '')
      category = idea.category
      pillar = resolveContentPillarForIdea({ category: idea.category, notes: idea.notes })
      ideaContext = buildIdeaContextFromRow(idea, topicRaw || undefined)
      const angleTail =
        idea.contentAngle?.trim().includes('\n') ? idea.contentAngle.trim().split(/\r?\n/).slice(1).join('\n') : ''
      extra = [angleTail, stripIdeaMetadataFromNotes(idea.notes ?? '')]
        .filter((line) => line && line.trim().length > 0)
        .join('\n')
    }

    const durationMode: 'auto' | 'manual' = dto.targetDurationSec != null ? 'manual' : 'auto'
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
      let llmInput: import('../llm/llm.types').LlmDraftInput = {
        topic,
        category,
        pillar,
        extra: extra || undefined,
        ideaContext,
        labEpisode: labEpisode ?? null,
        targetDurationSec: plan.targetDurationSec,
        maxScenes: plan.maxScenes,
        visualStyle: plan.visualStyle,
        targetSceneCount: plan.targetSceneCount,
        durationMode,
      }

      const llmStarted = Date.now()
      let fetchResult: Awaited<ReturnType<LlmAdapter['fetchDraftPayload']>>
      try {
        fetchResult = await this.llm.fetchDraftPayload(llmInput)
      } catch (error) {
        const log = buildLlmFailureLog(error, Date.now() - llmStarted, 'draft')
        this.logger.warn(JSON.stringify(log))
        throw mapLlmErrorToHttpException(error, 'draft')
      }

      if (!fetchResult.ok) {
        const failure = readFailureFromError(fetchResult.error)
        let recoveryId = ''
        try {
          const recovery = await this.draftRecovery.create({
            userId,
            ideaId,
            topic,
            pillar,
            category,
            durationMode,
            plan,
            rawText: fetchResult.rawText,
            failureStage: failure.stage,
            failureErrorCode: failure.errorCode,
            failureMessage: failure.message,
          })
          recoveryId = recovery.id
        } catch (persistError) {
          this.logger.warn(
            `draft recovery persist after parse fail: ${
              persistError instanceof Error ? persistError.message : String(persistError)
            }`,
          )
        }
        if (recoveryId) {
          throwDraftRecoveryHttpError(fetchResult.error.message, recoveryId, failure.stage, failure.errorCode)
        }
        throw new BadRequestException(fetchResult.error.message)
      }

      let raw = fetchResult.parsed
      let draft!: LlmDraft
      let pipelineSucceeded = false

      for (let regenAttempt = 0; regenAttempt <= DRAFT_CAPTION_REGEN_MAX; regenAttempt++) {
        const pipelineStarted = Date.now()
        try {
          const result = runDraftPipelineFromOptions(raw, { plan, durationMode })
          draft = result.draft
          pipelineSucceeded = true
          const pipelineMs = Date.now() - pipelineStarted
          if (result.autoFixes.length > 0) {
            this.logger.log(
              JSON.stringify(
                buildDraftPipelineSuccessLog({
                  autoFixes: result.autoFixes,
                  durationMs: pipelineMs,
                  sceneCount: draft.scenes.length,
                  hookLen: draft.hook.trim().length,
                  captionLen: draft.caption.trim().length,
                }),
              ),
            )
          }
          break
        } catch (error) {
          this.logger.warn(
            JSON.stringify(buildDraftPipelineFailureLog(error, Date.now() - pipelineStarted)),
          )
          const failure = readFailureFromError(error)
          const pipelineStage = error instanceof DraftPipelineError ? error.stage : failure.stage
          const canRegenGemini =
            regenAttempt < DRAFT_CAPTION_REGEN_MAX &&
            isCaptionMetadataPipelineError(failure.message) &&
            (pipelineStage === 'quality_tiktok' || pipelineStage === 'quality_caption')

          if (canRegenGemini) {
            llmInput = {
              ...llmInput,
              extra: [
                llmInput.extra,
                `Caption/hashtag lần trước chưa đạt: ${failure.message}. Dòng đầu caption: câu hỏi hoặc so sánh/tình huống kỹ thuật thực tế; cuối caption có câu hỏi tương tác; không "Phân tích chi tiết…". Giữ nội dung scenes, ưu tiên sửa caption/hashtag.`,
              ]
                .filter(Boolean)
                .join('\n'),
            }
            try {
              fetchResult = await this.llm.fetchDraftPayload(llmInput)
            } catch (regenErr) {
              const log = buildLlmFailureLog(regenErr, Date.now() - pipelineStarted, 'draft')
              this.logger.warn(JSON.stringify(log))
              throw mapLlmErrorToHttpException(regenErr, 'draft')
            }
            if (!fetchResult.ok) break
            raw = fetchResult.parsed
            continue
          }

          const userMessage = userFacingGenerateDraftFailure(failure.message, failure.errorCode)
          let recoveryId = ''
          try {
            const recovery = await this.draftRecovery.create({
              userId,
              ideaId,
              topic,
              pillar,
              category,
              durationMode,
              plan,
              rawText: fetchResult.rawText,
              workingJson: raw,
              failureStage: pipelineStage,
              failureErrorCode:
                error instanceof DraftPipelineError ? error.errorCode : failure.errorCode,
              failureMessage: failure.message,
            })
            recoveryId = recovery.id
          } catch (persistError) {
            this.logger.warn(
              `draft recovery persist after validation fail: ${
                persistError instanceof Error ? persistError.message : String(persistError)
              }`,
            )
          }
          if (recoveryId) {
            throwDraftRecoveryHttpError(userMessage, recoveryId, pipelineStage, failure.errorCode)
          }
          throw new BadRequestException(userMessage)
        }
      }

      if (!pipelineSucceeded) {
        throw new BadRequestException('AI đã tạo kịch bản nhưng phần mở đầu chưa đạt yêu cầu. Vui lòng thử lại.')
      }

      return await this.persistValidatedAiDraft(userId, ideaId, draft, plan, durationMode)
    } finally {
      this.generating.delete(userId)
    }
  }

  async persistValidatedAiDraft(
    userId: string,
    ideaId: string | null,
    draft: LlmDraft,
    plan: DraftPlan,
    durationMode: 'auto' | 'manual',
  ) {
    return this.persistGeneratedDraft(userId, ideaId, draft, plan, durationMode)
  }

  async replaceScriptFromAiDraft(
    userId: string,
    scriptId: string,
    draft: LlmDraft,
    plan: DraftPlan,
    durationMode: 'auto' | 'manual',
  ) {
    const existing = await this.prisma.script.findFirst({ where: { id: scriptId, userId } })
    if (!existing) throw new NotFoundException('Không tìm thấy kịch bản.')
    return this.prisma.$transaction(async (tx) =>
      replaceScriptFromAiDraftInTx(tx, scriptId, draft, plan, durationMode),
    )
  }

  private async persistGeneratedDraft(
    userId: string,
    ideaId: string | null,
    draft: LlmDraft,
    plan: DraftPlan,
    durationMode: 'auto' | 'manual',
  ) {
    return this.prisma.$transaction(async (tx) =>
      createScriptFromAiDraftInTx(tx, userId, ideaId, draft, plan, durationMode),
    )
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
    const rows = await findScriptPlatformPosts(tx, userId, scriptId, 'TIKTOK')
    const existing = assertSingleScriptPlatformPost(rows, 'TIKTOK', scriptId)
    if (existing) {
      await tx.contentPost.update({
        where: { id: existing.id },
        data: {
          publishedAt,
          postUrl,
          title: title.trim(),
          status: PostStatus.PUBLISHED,
        },
      })
      return
    }
    const script = await tx.script.findFirst({
      where: { id: scriptId, userId },
      select: { caption: true, hashtags: true },
    })
    try {
      await tx.contentPost.create({
        data: {
          userId,
          scriptId,
          title: title.trim(),
          platform: 'TIKTOK',
          status: PostStatus.PUBLISHED,
          publishedAt,
          postUrl,
          caption: script?.caption ?? '',
          hashtags: script?.hashtags ?? [],
        },
      })
    } catch (error) {
      if (!isPrismaUniqueViolation(error)) throw error
      const rows = await findScriptPlatformPosts(tx, userId, scriptId, 'TIKTOK')
      const raced = assertSingleScriptPlatformPost(rows, 'TIKTOK', scriptId)
      if (!raced) throw error
      await tx.contentPost.update({
        where: { id: raced.id },
        data: {
          publishedAt,
          postUrl,
          title: title.trim(),
          status: PostStatus.PUBLISHED,
        },
      })
    }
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

  private async ensureScenesFootageAudioMeta(
    userId: string,
    scenes: Array<{ footage?: { id: string; audioMetaProbed?: boolean } | null }>,
  ) {
    const ids = [...new Set(scenes.map((s) => s.footage?.id).filter((id): id is string => Boolean(id)))]
    const pending = ids.filter((footageId) => {
      const foot = scenes.find((s) => s.footage?.id === footageId)?.footage
      return foot && !foot.audioMetaProbed
    })
    await Promise.allSettled(
      pending.map((footageId) => this.footage.ensureAudioMetaProbed(userId, footageId)),
    )
  }

  private async ownedIdeaId(userId: string, ideaId?: string | null) {
    if (ideaId == null || ideaId === '') return null
    const idea = await this.prisma.idea.findFirst({ where: { id: ideaId, userId } })
    if (!idea) throw new BadRequestException('Idea does not belong to the current user.')
    return idea.id
  }
}

function withFootagePreviewUrl<T extends { id: string } | null | undefined>(footage: T) {
  if (!footage) return footage
  return { ...footage, previewUrl: `/footage/${footage.id}/file` }
}

function mapSceneRow<
  T extends {
    generatedImage?: Parameters<typeof withImagePreviewUrl>[0]
    footage?: { id: string } | null
  },
>(row: T) {
  return {
    ...row,
    generatedImage: withImagePreviewUrl(row.generatedImage),
    footage: withFootagePreviewUrl(row.footage),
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
