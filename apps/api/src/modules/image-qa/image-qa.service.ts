import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  assessOfficialProductionExport,
  buildImageQaVisionUserPrompt,
  buildSceneImageContracts,
  formatVisualBibleCopyBlock,
  parseVisualBibleFromIntroduction,
  IMAGE_QA_POLICY_VERSION,
  coverContractFingerprint,
  imageQaCacheKeyMatches,
  referencePackFingerprint,
  sceneContractFingerprint,
  deriveRuleHintFromFinding,
  feedbackRulesForScript,
  type FeedbackKind,
  type ProductionFeedbackRecord,
  parseImageQaModelJson,
  parseLabEpisodeFromNotes,
  readProductionLock,
  resolveImageQaStatus,
  type ImageQaFinding,
  type ImageQaUserApproval,
} from '@fcs/shared'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../database/prisma.service'
import {
  createGeminiVisionQaClient,
  type GeminiVisionQaClient,
} from './gemini-vision-qa.client'
import { geminiVisionQaModel, resolveGeminiVisionRuntime } from './gemini-vision-config'
import { loadCoverImageBytes, loadSceneImageBytes, sha256Hex, tryLoadBrandLogo } from './image-qa.assets'
import { sceneUsesVideoForRender } from '@fcs/shared'

const BATCH_CONCURRENCY = 2
const BATCH_TIMEOUT_MS = (() => {
  const raw = Number(process.env.IMAGE_QA_BATCH_TIMEOUT_MS)
  return Number.isFinite(raw) && raw > 0 ? raw : 20 * 60_000
})()
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 30

type ScriptRow = {
  id: string
  title: string
  introduction: string
  tiktokCoverStoredName: string
  scenes: Array<{
    id: string
    sceneOrder: number
    narration: string
    screenText: string
    visualDescription: string
    imagePromptEn: string
    duration: number
    renderMediaKind?: 'IMAGE' | 'VIDEO'
    footageAssetId?: string | null
    footage?: {
      id: string
      originalName: string
      durationMs: number
      width: number
      height: number
      format: string
    } | null
    generatedImageAssetId: string | null
    generatedImage: { id: string; storedName: string; mimeType: string } | null
  }>
  idea: { notes: string } | null
}

@Injectable()
export class ImageQaService {
  private readonly logger = new Logger(ImageQaService.name)
  private readonly vision: GeminiVisionQaClient
  private readonly rateHits = new Map<string, number[]>()
  private readonly batchInFlight = new Set<string>()
  private readonly assetQaInFlight = new Set<string>()

  constructor(private readonly prisma: PrismaService) {
    this.vision = createGeminiVisionQaClient()
  }

  private assetQaKey(scriptId: string, assetKind: 'COVER' | 'SCENE', sceneId?: string) {
    return `${scriptId}:${assetKind}:${sceneId ?? 'cover'}`
  }

  private beginAssetQa(key: string) {
    if (this.assetQaInFlight.has(key)) {
      throw new ConflictException('Image QA đang chạy cho ảnh này.')
    }
    this.assetQaInFlight.add(key)
  }

  private endAssetQa(key: string) {
    this.assetQaInFlight.delete(key)
  }

  private bumpRate(userId: string) {
    const now = Date.now()
    const prev = this.rateHits.get(userId) ?? []
    const kept = prev.filter((t) => now - t < RATE_WINDOW_MS)
    if (kept.length >= RATE_MAX) {
      throw new ServiceUnavailableException('Quá nhiều yêu cầu Image QA — thử lại sau.')
    }
    kept.push(now)
    this.rateHits.set(userId, kept)
  }

  private async loadScript(userId: string, scriptId: string): Promise<ScriptRow> {
    const row = await this.prisma.script.findFirst({
      where: { id: scriptId, userId },
      include: {
        idea: { select: { notes: true } },
        scenes: {
          orderBy: { sceneOrder: 'asc' },
          include: {
            generatedImage: { select: { id: true, storedName: true, mimeType: true } },
            footage: {
              select: { id: true, originalName: true, durationMs: true, width: true, height: true, format: true },
            },
          },
        },
      },
    })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    return row as ScriptRow
  }

  private productionGate(row: ScriptRow) {
    const assessment = assessOfficialProductionExport({
      id: row.id,
      title: row.title,
      introduction: row.introduction,
      scenes: row.scenes.map((s) => ({
        sceneOrder: s.sceneOrder,
        narration: s.narration,
        screenText: s.screenText,
        visualDescription: s.visualDescription,
        imagePromptEn: s.imagePromptEn,
        duration: s.duration,
        generatedImageAssetId: s.generatedImageAssetId,
      })),
    })
    if (!assessment.allowed || !assessment.lock || !assessment.snapshotHash || !assessment.report) {
      if (assessment.code === 'DRIFT') throw new ConflictException(assessment.message)
      throw new BadRequestException(assessment.message ?? 'Production Lock chưa sẵn sàng cho Image QA.')
    }
    return {
      lock: assessment.lock,
      snapshotHash: assessment.snapshotHash,
      contracts: assessment.report.contracts,
      episode: row.idea?.notes ? parseLabEpisodeFromNotes(row.idea.notes) : undefined,
    }
  }

  private isRunStale(
    run: {
      status: string
      snapshotHash: string
      lockVersion: number
      qaPolicyVersion: string
      assetKind: string
      imageAssetId: string | null
      coverStoredName: string
    },
    ctx: { snapshotHash: string; lockVersion: number; imageAssetId?: string | null; coverStoredName?: string },
  ) {
    if (run.status === 'STALE') return true
    if (run.snapshotHash !== ctx.snapshotHash) return true
    if (run.lockVersion !== ctx.lockVersion) return true
    if (run.qaPolicyVersion !== IMAGE_QA_POLICY_VERSION) return true
    if (run.assetKind === 'COVER' && ctx.coverStoredName && run.coverStoredName !== ctx.coverStoredName) return true
    if (run.assetKind === 'SCENE' && ctx.imageAssetId != null && run.imageAssetId !== ctx.imageAssetId) return true
    return false
  }

  private productionGateOrNull(row: ScriptRow) {
    const assessment = assessOfficialProductionExport({
      id: row.id,
      title: row.title,
      introduction: row.introduction,
      scenes: row.scenes.map((s) => ({
        sceneOrder: s.sceneOrder,
        narration: s.narration,
        screenText: s.screenText,
        visualDescription: s.visualDescription,
        imagePromptEn: s.imagePromptEn,
        duration: s.duration,
        generatedImageAssetId: s.generatedImageAssetId,
      })),
    })
    if (!assessment.allowed || !assessment.lock || !assessment.snapshotHash || !assessment.report) {
      return { ready: false, blockCode: assessment.code, message: assessment.message, gate: null }
    }
    return {
      ready: true,
      blockCode: undefined,
      message: undefined,
      gate: {
        lock: assessment.lock,
        snapshotHash: assessment.snapshotHash,
        contracts: assessment.report.contracts,
        episode: row.idea?.notes ? parseLabEpisodeFromNotes(row.idea.notes) : undefined,
      },
    }
  }

  async getSummary(userId: string, scriptId: string) {
    const row = await this.loadScript(userId, scriptId)
    const lock = readProductionLock(row.introduction)
    const gateWrap = this.productionGateOrNull(row)
    const gate = gateWrap.gate

    const runs = await this.prisma.imageQaRun.findMany({
      where: { userId, scriptId },
      orderBy: { createdAt: 'desc' },
    })

    const latestCover = runs.find((r) => r.assetKind === 'COVER')

    const sceneViews = row.scenes.map((scene) => {
      if (sceneUsesVideoForRender(scene)) {
        const foot = scene.footage
        const status = foot?.id ? 'VIDEO' : 'UNCHECKED'
        return {
          sceneId: scene.id,
          sceneOrder: scene.sceneOrder,
          hasImage: false,
          usesVideo: true,
          status,
          view: foot
            ? {
                summary: 'Cảnh video MP4 — không chạy Gemini Image QA.',
                footageId: foot.id,
                originalName: foot.originalName,
                durationMs: foot.durationMs,
                width: foot.width,
                height: foot.height,
                format: foot.format,
              }
            : null,
        }
      }
      const image = scene.generatedImage
      const latest = runs.find(
        (r) => r.assetKind === 'SCENE' && r.sceneId === scene.id && r.imageAssetId === scene.generatedImageAssetId,
      )
      const contract = gate?.contracts.find((c) => c.sceneNumber === scene.sceneOrder)
      let status = 'UNCHECKED'
      let view: Record<string, unknown> | null = null
      if (latest && gate) {
        const stale = this.isRunStale(latest, {
          snapshotHash: gate.snapshotHash,
          lockVersion: gate.lock.version,
          imageAssetId: scene.generatedImageAssetId,
        })
        status = stale ? 'STALE' : latest.status
        view = {
          runId: latest.id,
          status,
          userApproval: latest.userApproval,
          summary: latest.summary,
          findings: latest.findings as ImageQaFinding[],
          unverifiableChecks: latest.unverifiableChecks,
          checkedAt: latest.checkedAt,
          overrideReason: latest.overrideReason,
          sceneOrder: scene.sceneOrder,
          sceneId: scene.id,
          imageAssetId: scene.generatedImageAssetId,
          contract,
        }
      } else if (!image?.id) {
        status = 'UNCHECKED'
      }
      return {
        sceneId: scene.id,
        sceneOrder: scene.sceneOrder,
        hasImage: Boolean(image),
        usesVideo: false,
        status,
        view,
      }
    })

    let coverStatus = row.tiktokCoverStoredName ? 'UNCHECKED' : 'UNCHECKED'
    let coverView: Record<string, unknown> | null = null
    if (latestCover && gate && row.tiktokCoverStoredName) {
      const stale = this.isRunStale(latestCover, {
        snapshotHash: gate.snapshotHash,
        lockVersion: gate.lock.version,
        coverStoredName: row.tiktokCoverStoredName,
      })
      coverStatus = stale ? 'STALE' : latestCover.status
      coverView = {
        runId: latestCover.id,
        status: coverStatus,
        userApproval: latestCover.userApproval,
        summary: latestCover.summary,
        findings: latestCover.findings,
        checkedAt: latestCover.checkedAt,
        contract: {
          kind: 'COVER',
          title: gate.lock.scriptTitle,
          exactCoverTitle: gate.lock.scriptTitle,
        },
      }
    }

    const counts = { total: 0, pass: 0, review: 0, fail: 0, unchecked: 0, stale: 0, error: 0 }
    if (row.tiktokCoverStoredName) {
      counts.total += 1
      this.bumpCount(counts, coverStatus)
    }
    for (const s of sceneViews) {
      if ('usesVideo' in s && s.usesVideo) {
        if (s.status === 'VIDEO') {
          counts.total += 1
          counts.pass += 1
        }
        continue
      }
      if (!s.hasImage) continue
      counts.total += 1
      this.bumpCount(counts, s.status)
    }

    const feedbackRows = await this.prisma.imageQaFeedback.findMany({
      where: { userId, scriptId },
      orderBy: { createdAt: 'asc' },
    })
    const feedbackRecords: ProductionFeedbackRecord[] = feedbackRows.map((f) => ({
      id: f.id,
      scriptId: f.scriptId,
      sourceRunId: f.sourceRunId,
      kind: f.kind as FeedbackKind,
      category: f.category,
      summary: f.summary,
      ruleHint: f.ruleHint,
      sceneOrder: f.sceneOrder,
      createdAt: f.createdAt.toISOString(),
    }))
    const metrics = {
      ...this.computeFirstPassMetrics(row, runs, feedbackRecords),
      assetsNeedingFix: counts.fail,
    }

    return {
      lockVersion: lock?.version ?? null,
      snapshotHash: gate?.snapshotHash ?? null,
      qaPolicyVersion: IMAGE_QA_POLICY_VERSION,
      modelId: geminiVisionQaModel(),
      visionRuntime: resolveGeminiVisionRuntime(),
      ready: gateWrap.ready,
      blockCode: gateWrap.blockCode ?? null,
      blockMessage: gateWrap.message ?? null,
      summary: counts,
      metrics,
      learnedRuleCount: feedbackRulesForScript(feedbackRecords, scriptId).length,
      cover: row.tiktokCoverStoredName ? { status: coverStatus, view: coverView } : null,
      scenes: sceneViews,
    }
  }

  private computeFirstPassMetrics(
    row: ScriptRow,
    runs: Array<{
      assetKind: string
      sceneId: string | null
      imageAssetId: string | null
      status: string
      checkedAt: Date | null
      createdAt: Date
      findings: unknown
    }>,
    feedbacks: ProductionFeedbackRecord[],
  ) {
    type AssetKey = { kind: 'COVER' } | { kind: 'SCENE'; sceneId: string; imageAssetId: string }
    const assets: AssetKey[] = []
    if (row.tiktokCoverStoredName) assets.push({ kind: 'COVER' })
    for (const s of row.scenes) {
      if (sceneUsesVideoForRender(s)) continue
      if (s.generatedImageAssetId) {
        assets.push({ kind: 'SCENE', sceneId: s.id, imageAssetId: s.generatedImageAssetId })
      }
    }

    let firstPassChecked = 0
    let firstPassPass = 0
    let correctionRuns = 0
    const errorCategories: Record<string, number> = {}

    for (const asset of assets) {
      const relevant = runs
        .filter((r) => {
          if (asset.kind === 'COVER') return r.assetKind === 'COVER'
          return r.assetKind === 'SCENE' && r.sceneId === asset.sceneId && r.imageAssetId === asset.imageAssetId
        })
        .filter((r) => r.checkedAt && r.status !== 'STALE' && r.status !== 'ERROR')
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())

      if (relevant.length === 0) continue
      firstPassChecked++
      if (relevant[0]!.status === 'PASS') firstPassPass++
      if (relevant.length > 1) correctionRuns += relevant.length - 1
      for (const r of relevant) {
        if (r.status !== 'FAIL' && r.status !== 'REVIEW') continue
        for (const f of (r.findings as ImageQaFinding[]) ?? []) {
          if (f.severity === 'BLOCKER' || f.severity === 'WARNING') {
            errorCategories[f.category] = (errorCategories[f.category] ?? 0) + 1
          }
        }
      }
    }

    return {
      assetsFirstPassChecked: firstPassChecked,
      firstPassPassRate: firstPassChecked > 0 ? firstPassPass / firstPassChecked : null,
      totalCorrectionRuns: correctionRuns,
      avgCorrectionsPerCheckedAsset:
        firstPassChecked > 0 ? Math.round((correctionRuns / firstPassChecked) * 100) / 100 : null,
      topErrorCategories: Object.entries(errorCategories)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([category, count]) => ({ category, count })),
      confirmedFalsePositives: feedbacks.filter((f) => f.kind === 'FALSE_POSITIVE').length,
    }
  }

  private async loadLearnedRules(scriptId: string): Promise<string[]> {
    const rows = await this.prisma.imageQaFeedback.findMany({
      where: { scriptId, kind: 'CONFIRMED_ERROR' },
      orderBy: { createdAt: 'asc' },
      take: 24,
    })
    const records: ProductionFeedbackRecord[] = rows.map((f) => ({
      id: f.id,
      scriptId: f.scriptId,
      sourceRunId: f.sourceRunId,
      kind: 'CONFIRMED_ERROR',
      category: f.category,
      summary: f.summary,
      ruleHint: f.ruleHint,
      sceneOrder: f.sceneOrder,
      createdAt: f.createdAt.toISOString(),
    }))
    return feedbackRulesForScript(records, scriptId)
  }

  private bumpCount(counts: Record<string, number>, status: string) {
    const key = status.toLowerCase()
    if (key in counts) counts[key] += 1
    else counts.unchecked += 1
  }

  private async findCacheHit(
    scriptId: string,
    assetKind: string,
    sceneId: string | null,
    imageAssetId: string | null,
    expected: {
      assetContentHash: string
      snapshotHash: string
      contractFingerprint: string
      referencePackHash: string
    },
  ) {
    const modelId = geminiVisionQaModel()
    const rows = await this.prisma.imageQaRun.findMany({
      where: {
        scriptId,
        assetKind,
        sceneId,
        imageAssetId,
        qaPolicyVersion: IMAGE_QA_POLICY_VERSION,
        modelId,
        status: { in: ['PASS', 'REVIEW', 'FAIL'] },
      },
      orderBy: { checkedAt: 'desc' },
      take: 5,
    })
  return (
    rows.find((r) =>
      imageQaCacheKeyMatches(
        {
          assetContentHash: r.assetContentHash,
          snapshotHash: r.snapshotHash,
          qaPolicyVersion: r.qaPolicyVersion,
          modelId: r.modelId,
          contractFingerprint: r.contractFingerprint,
          referencePackHash: r.referencePackHash,
        },
        {
          ...expected,
          qaPolicyVersion: IMAGE_QA_POLICY_VERSION,
          modelId,
        },
      ),
    ) ?? null
  )
  }

  private async markPreviousStale(scriptId: string, assetKind: string, sceneId: string | null, imageAssetId: string | null) {
    await this.prisma.imageQaRun.updateMany({
      where: {
        scriptId,
        assetKind,
        sceneId,
        imageAssetId,
        status: { in: ['PASS', 'REVIEW', 'FAIL'] },
      },
      data: { status: 'STALE', updatedAt: new Date() },
    })
  }

  private async persistRun(input: {
    userId: string
    scriptId: string
    assetKind: string
    sceneId: string | null
    imageAssetId: string | null
    coverStoredName: string
    assetContentHash: string
    lockVersion: number
    snapshotHash: string
    status: string
    summary: string
    findings: ImageQaFinding[]
    unverifiable: string[]
    errorMessage?: string
    contractFingerprint: string
    referencePackHash: string
    promptTokens?: number
    completionTokens?: number
  }) {
    await this.markPreviousStale(input.scriptId, input.assetKind, input.sceneId, input.imageAssetId)
    return this.prisma.imageQaRun.create({
      data: {
        userId: input.userId,
        scriptId: input.scriptId,
        assetKind: input.assetKind,
        sceneId: input.sceneId,
        imageAssetId: input.imageAssetId,
        coverStoredName: input.coverStoredName,
        assetContentHash: input.assetContentHash,
        lockVersion: input.lockVersion,
        snapshotHash: input.snapshotHash,
        qaPolicyVersion: IMAGE_QA_POLICY_VERSION,
        modelId: geminiVisionQaModel(),
        status: input.status,
        summary: input.summary,
        findings: input.findings as unknown as Prisma.InputJsonValue,
        unverifiableChecks: input.unverifiable as unknown as Prisma.InputJsonValue,
        checkedAt: input.errorMessage ? null : new Date(),
        errorMessage: input.errorMessage ?? '',
        contractFingerprint: input.contractFingerprint,
        referencePackHash: input.referencePackHash,
        promptTokens: input.promptTokens ?? 0,
        completionTokens: input.completionTokens ?? 0,
      },
    })
  }

  private async assertPersistContextStillValid(
    userId: string,
    scriptId: string,
    ctx: {
      snapshotHash: string
      lockVersion: number
      assetContentHash: string
      imageAssetId: string | null
      sceneId: string | null
      coverStoredName: string
    },
  ) {
    const row = await this.loadScript(userId, scriptId)
    const gate = this.productionGate(row)
    if (gate.snapshotHash !== ctx.snapshotHash || gate.lock.version !== ctx.lockVersion) {
      throw new ConflictException('Production Lock đã đổi trong lúc QA — kết quả không được lưu.')
    }
    if (ctx.sceneId) {
      const scene = row.scenes.find((s) => s.id === ctx.sceneId)
      if (!scene?.generatedImageAssetId || scene.generatedImageAssetId !== ctx.imageAssetId) {
        throw new ConflictException('Ảnh cảnh đã đổi trong lúc QA — chạy lại kiểm tra.')
      }
      const { buffer } = await loadSceneImageBytes(userId, scene.generatedImage!.id, scene.generatedImage!.storedName)
      if (sha256Hex(buffer) !== ctx.assetContentHash) {
        throw new ConflictException('Nội dung file ảnh đã đổi trong lúc QA.')
      }
    } else if (row.tiktokCoverStoredName !== ctx.coverStoredName) {
      throw new ConflictException('Cover đã đổi trong lúc QA.')
    }
  }

  async checkCover(userId: string, scriptId: string, force = false) {
    this.bumpRate(userId)
    const qaKey = this.assetQaKey(scriptId, 'COVER')
    this.beginAssetQa(qaKey)
    try {
    const row = await this.loadScript(userId, scriptId)
    if (!row.tiktokCoverStoredName) throw new BadRequestException('Chưa có ảnh bìa TikTok.')
    const gate = this.productionGate(row)
    const { buffer, mimeType } = await loadCoverImageBytes(userId, scriptId, row.tiktokCoverStoredName)
    const assetContentHash = sha256Hex(buffer)

    const logo = await tryLoadBrandLogo(gate.episode)
    const referencePackHash = referencePackFingerprint({
      hasLogoBinary: Boolean(logo),
      logoContentHash: logo ? sha256Hex(Buffer.from(logo.base64, 'base64')) : null,
    })
    const contractFingerprint = coverContractFingerprint(gate.lock.scriptTitle)
    const cacheCtx = { assetContentHash, snapshotHash: gate.snapshotHash, contractFingerprint, referencePackHash }

    if (!force) {
      const cached = await this.findCacheHit(scriptId, 'COVER', null, null, cacheCtx)
      if (cached) return { ...cached, cacheHit: true }
    }
    const bibleParsed = parseVisualBibleFromIntroduction(row.introduction)
    const visualBibleBlock = bibleParsed ? formatVisualBibleCopyBlock(bibleParsed) : undefined
    const learnedRules = await this.loadLearnedRules(scriptId)
    const prompt = buildImageQaVisionUserPrompt({
      assetKind: 'COVER',
      episodeNumber: gate.episode,
      scriptId,
      lockVersion: gate.lock.version,
      snapshotHash: gate.snapshotHash,
      title: gate.lock.scriptTitle,
      coverTitle: gate.lock.scriptTitle,
      visualBibleBlock,
      environmentLock: gate.lock.primaryEnvironment,
      characterLockSummary: gate.lock.characterLockSummary,
      hasLogoReference: Boolean(logo),
      hasCharacterReference: false,
      learnedRules,
    })

    try {
      const analyzed = await this.vision.analyze({
        userPrompt: prompt,
        image: { mimeType, base64: buffer.toString('base64') },
        logo: logo ?? undefined,
        episodeNumber: gate.episode,
      })
      await this.assertPersistContextStillValid(userId, scriptId, {
        snapshotHash: gate.snapshotHash,
        lockVersion: gate.lock.version,
        assetContentHash,
        imageAssetId: null,
        sceneId: null,
        coverStoredName: row.tiktokCoverStoredName,
      })
      const parsed = parseImageQaModelJson(analyzed.text)
      if (!parsed) {
        return this.persistRun({
          userId,
          scriptId,
          assetKind: 'COVER',
          sceneId: null,
          imageAssetId: null,
          coverStoredName: row.tiktokCoverStoredName,
          assetContentHash,
          lockVersion: gate.lock.version,
          snapshotHash: gate.snapshotHash,
          contractFingerprint,
          referencePackHash,
          status: 'ERROR',
          summary: 'JSON không hợp lệ từ Gemini.',
          findings: [],
          unverifiable: [],
          errorMessage: 'parse_failed',
          promptTokens: analyzed.promptTokens,
          completionTokens: analyzed.completionTokens,
        })
      }
      const status = resolveImageQaStatus(parsed.findings, parsed.unverifiableChecks)
      this.logger.log(
        JSON.stringify({
          event: 'image_qa.complete',
          scriptId,
          assetKind: 'COVER',
          status,
          findings: parsed.findings.length,
          promptTokens: analyzed.promptTokens,
          completionTokens: analyzed.completionTokens,
        }),
      )
      return this.persistRun({
        userId,
        scriptId,
        assetKind: 'COVER',
        sceneId: null,
        imageAssetId: null,
        coverStoredName: row.tiktokCoverStoredName,
        assetContentHash,
        lockVersion: gate.lock.version,
        snapshotHash: gate.snapshotHash,
        contractFingerprint,
        referencePackHash,
        status,
        summary: parsed.summary,
        findings: parsed.findings,
        unverifiable: parsed.unverifiableChecks,
        promptTokens: analyzed.promptTokens,
        completionTokens: analyzed.completionTokens,
      })
    } catch (error) {
      if (error instanceof ConflictException) throw error
      const message = error instanceof Error ? error.message : 'Gemini Vision lỗi.'
      this.logger.warn(`image_qa.cover error script=${scriptId} ${message}`)
      return this.persistRun({
        userId,
        scriptId,
        assetKind: 'COVER',
        sceneId: null,
        imageAssetId: null,
        coverStoredName: row.tiktokCoverStoredName,
        assetContentHash,
        lockVersion: gate.lock.version,
        snapshotHash: gate.snapshotHash,
        contractFingerprint,
        referencePackHash,
        status: 'ERROR',
        summary: message,
        findings: [],
        unverifiable: [],
        errorMessage: message,
      })
    }
    } finally {
      this.endAssetQa(qaKey)
    }
  }

  async checkScene(userId: string, scriptId: string, sceneId: string, force = false) {
    this.bumpRate(userId)
    const qaKey = this.assetQaKey(scriptId, 'SCENE', sceneId)
    this.beginAssetQa(qaKey)
    try {
    const row = await this.loadScript(userId, scriptId)
    const scene = row.scenes.find((s) => s.id === sceneId)
    if (!scene) throw new NotFoundException('Không tìm thấy cảnh.')
    if (sceneUsesVideoForRender(scene)) {
      throw new BadRequestException('Cảnh đang dùng video MP4 — không gửi Image QA.')
    }
    if (!scene.generatedImageAssetId || !scene.generatedImage) {
      throw new BadRequestException('Cảnh chưa có ảnh được chọn.')
    }
    const gate = this.productionGate(row)
    const contract = gate.contracts.find((c) => c.sceneNumber === scene.sceneOrder)
    if (!contract) throw new BadRequestException('Thiếu Scene Image Contract.')

    const { buffer, mimeType } = await loadSceneImageBytes(
      userId,
      scene.generatedImage.id,
      scene.generatedImage.storedName,
    )
    const assetContentHash = sha256Hex(buffer)

    const contracts = buildSceneImageContracts(row.introduction, gate.lock.scenes)
    const lockedContract = contracts.find((c) => c.sceneNumber === scene.sceneOrder) ?? contract
    const referencePackHash = referencePackFingerprint({
      hasLogoBinary: false,
      logoContentHash: null,
    })
    const contractFingerprint = sceneContractFingerprint(lockedContract)
    const cacheCtx = { assetContentHash, snapshotHash: gate.snapshotHash, contractFingerprint, referencePackHash }

    if (!force) {
      const cached = await this.findCacheHit(scriptId, 'SCENE', scene.id, scene.generatedImageAssetId, cacheCtx)
      if (cached) return { ...cached, cacheHit: true }
    }

    const bibleParsed = parseVisualBibleFromIntroduction(row.introduction)
    const visualBibleBlock = bibleParsed ? formatVisualBibleCopyBlock(bibleParsed) : undefined
    const learnedRules = await this.loadLearnedRules(scriptId)
    const prompt = buildImageQaVisionUserPrompt({
      assetKind: 'SCENE',
      episodeNumber: gate.episode,
      scriptId,
      lockVersion: gate.lock.version,
      snapshotHash: gate.snapshotHash,
      title: gate.lock.scriptTitle,
      sceneNumber: scene.sceneOrder,
      contract: lockedContract,
      visualBibleBlock,
      environmentLock: lockedContract.environmentLock,
      characterLockSummary: gate.lock.characterLockSummary,
      hasLogoReference: false,
      hasCharacterReference: false,
      learnedRules,
    })

    try {
      const analyzed = await this.vision.analyze({
        userPrompt: prompt,
        image: { mimeType, base64: buffer.toString('base64') },
        episodeNumber: gate.episode,
      })
      await this.assertPersistContextStillValid(userId, scriptId, {
        snapshotHash: gate.snapshotHash,
        lockVersion: gate.lock.version,
        assetContentHash,
        imageAssetId: scene.generatedImageAssetId,
        sceneId: scene.id,
        coverStoredName: '',
      })
      const parsed = parseImageQaModelJson(analyzed.text)
      if (!parsed) {
        return this.persistRun({
          userId,
          scriptId,
          assetKind: 'SCENE',
          sceneId: scene.id,
          imageAssetId: scene.generatedImageAssetId,
          coverStoredName: '',
          assetContentHash,
          lockVersion: gate.lock.version,
          snapshotHash: gate.snapshotHash,
          contractFingerprint,
          referencePackHash,
          status: 'ERROR',
          summary: 'JSON không hợp lệ từ Gemini.',
          findings: [],
          unverifiable: [],
          errorMessage: 'parse_failed',
          promptTokens: analyzed.promptTokens,
          completionTokens: analyzed.completionTokens,
        })
      }
      const status = resolveImageQaStatus(parsed.findings, parsed.unverifiableChecks)
      this.logger.log(
        JSON.stringify({
          event: 'image_qa.complete',
          scriptId,
          assetKind: 'SCENE',
          sceneId: scene.id,
          status,
          findings: parsed.findings.length,
          promptTokens: analyzed.promptTokens,
          completionTokens: analyzed.completionTokens,
        }),
      )
      return this.persistRun({
        userId,
        scriptId,
        assetKind: 'SCENE',
        sceneId: scene.id,
        imageAssetId: scene.generatedImageAssetId,
        coverStoredName: '',
        assetContentHash,
        lockVersion: gate.lock.version,
        snapshotHash: gate.snapshotHash,
        contractFingerprint,
        referencePackHash,
        status,
        summary: parsed.summary,
        findings: parsed.findings,
        unverifiable: parsed.unverifiableChecks,
        promptTokens: analyzed.promptTokens,
        completionTokens: analyzed.completionTokens,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini Vision lỗi.'
      if (error instanceof ConflictException) throw error
      this.logger.warn(`image_qa.scene error script=${scriptId} scene=${sceneId} ${message}`)
      return this.persistRun({
        userId,
        scriptId,
        assetKind: 'SCENE',
        sceneId: scene.id,
        imageAssetId: scene.generatedImageAssetId,
        coverStoredName: '',
        assetContentHash,
        lockVersion: gate.lock.version,
        snapshotHash: gate.snapshotHash,
        contractFingerprint,
        referencePackHash,
        status: 'ERROR',
        summary: message,
        findings: [],
        unverifiable: [],
        errorMessage: message,
      })
    }
    } finally {
      this.endAssetQa(qaKey)
    }
  }

  async checkBatch(userId: string, scriptId: string, force = false, onlyMissing = false) {
    if (this.batchInFlight.has(scriptId)) {
      throw new ConflictException('Batch Image QA đang chạy cho kịch bản này.')
    }
    this.batchInFlight.add(scriptId)
  try {
    const row = await this.loadScript(userId, scriptId)
    this.productionGate(row)
    const statusSnap = onlyMissing && !force ? await this.getSummary(userId, scriptId) : null
    const needsQa = (status: string) => status === 'UNCHECKED' || status === 'STALE' || status === 'ERROR'

    const targets: Array<{ label: string; run: () => Promise<unknown> }> = []
    if (row.tiktokCoverStoredName) {
      const coverSt = statusSnap?.cover?.status ?? 'UNCHECKED'
      if (!onlyMissing || force || needsQa(coverSt)) {
        targets.push({ label: 'cover', run: () => this.checkCover(userId, scriptId, force) })
      }
    }
    for (const scene of row.scenes) {
      if (sceneUsesVideoForRender(scene)) continue
      if (scene.generatedImageAssetId) {
        const st = statusSnap?.scenes.find((s) => s.sceneId === scene.id)?.status ?? 'UNCHECKED'
        if (!onlyMissing || force || needsQa(st)) {
          targets.push({
            label: `scene-${scene.sceneOrder}`,
            run: () => this.checkScene(userId, scriptId, scene.id, force),
          })
        }
      }
    }
    if (targets.length === 0) {
      throw new BadRequestException(
        onlyMissing ? 'Không còn ảnh cần QA (hoặc tất cả đã có kết quả hợp lệ).' : 'Không có ảnh (bìa/cảnh) để kiểm tra.',
      )
    }

    let index = 0
    const slots = Math.min(BATCH_CONCURRENCY, targets.length) || 1
    const settled: PromiseSettledResult<unknown>[] = new Array(targets.length)
    const workers = Array.from({ length: slots }, async () => {
      while (index < targets.length) {
        const i = index++
        try {
          const value = await targets[i]!.run()
          settled[i] = { status: 'fulfilled', value }
        } catch (reason) {
          settled[i] = { status: 'rejected', reason }
        }
      }
    })
    await Promise.race([
      Promise.all(workers),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new ServiceUnavailableException('Batch Image QA quá thời gian.')), BATCH_TIMEOUT_MS)
      }),
    ])

    let completed = 0
    let failed = 0
    let cached = 0
    const results = settled.map((outcome, i) => {
      if (outcome.status === 'fulfilled') {
        completed++
        const v = outcome.value as { cacheHit?: boolean } | null
        if (v?.cacheHit) cached++
        return { label: targets[i]!.label, ok: true, cached: Boolean(v?.cacheHit), result: outcome.value }
      }
      failed++
      const reason =
        outcome.reason instanceof Error
          ? outcome.reason.message
          : outcome.reason != null
            ? String(outcome.reason)
            : 'Lỗi không xác định'
      return { label: targets[i]!.label, ok: false, error: reason }
    })
    const assetTotal =
      (row.tiktokCoverStoredName ? 1 : 0) + row.scenes.filter((s) => s.generatedImageAssetId).length
    const skipped = onlyMissing && !force ? Math.max(0, assetTotal - targets.length) : 0
    return { total: targets.length, completed, failed, cached, skipped, results }
  } finally {
    this.batchInFlight.delete(scriptId)
  }
  }

  async approvePassingAssets(userId: string, scriptId: string) {
    await this.loadScript(userId, scriptId)
    const summary = await this.getSummary(userId, scriptId)
  if (!summary.ready) throw new BadRequestException(summary.blockMessage ?? 'Chưa sẵn sàng Image QA.')
    const runIds: string[] = []
    if (summary.cover?.status === 'PASS' && summary.cover.view?.runId) {
      runIds.push(String(summary.cover.view.runId))
    }
    for (const s of summary.scenes) {
      if (s.status === 'PASS' && s.view?.runId) runIds.push(String(s.view.runId))
    }
    if (runIds.length === 0) throw new BadRequestException('Không có ảnh PASS để duyệt.')
    const approved: string[] = []
    const errors: string[] = []
    for (const runId of runIds) {
      try {
        await this.setApproval(userId, scriptId, runId, 'APPROVED')
        approved.push(runId)
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e))
      }
    }
    return { approved: approved.length, runIds: approved, errors }
  }

  async setApproval(
    userId: string,
    scriptId: string,
    runId: string,
    approval: ImageQaUserApproval,
    overrideReason?: string,
  ) {
    const run = await this.prisma.imageQaRun.findFirst({ where: { id: runId, userId, scriptId } })
    if (!run) throw new NotFoundException('Không tìm thấy kết quả QA.')
    if (approval === 'OVERRIDE_FAIL' && !overrideReason?.trim()) {
      throw new BadRequestException('Cần lý do khi override FAIL.')
    }
    if (run.status === 'ERROR') {
      throw new BadRequestException('Không duyệt run lỗi ERROR — chạy QA lại.')
    }
    const row = await this.loadScript(userId, scriptId)
    const gateWrap = this.productionGateOrNull(row)
    if (!gateWrap.gate) {
      throw new BadRequestException(gateWrap.message ?? 'Production Lock không hợp lệ.')
    }
    const stale = this.isRunStale(run, {
      snapshotHash: gateWrap.gate.snapshotHash,
      lockVersion: gateWrap.gate.lock.version,
      imageAssetId: run.imageAssetId,
      coverStoredName: row.tiktokCoverStoredName,
    })
    if (stale || run.status === 'STALE') {
      throw new BadRequestException('Kết quả QA đã STALE — chạy lại trước khi duyệt.')
    }

    const updated = await this.prisma.imageQaRun.update({
      where: { id: runId },
      data: {
        userApproval: approval,
        overrideReason: overrideReason?.trim() ?? '',
      },
    })

    if (approval === 'OVERRIDE_FAIL') {
      await this.prisma.imageQaFeedback.create({
        data: {
          userId,
          scriptId,
          sourceRunId: runId,
          kind: 'OVERRIDE_FAIL',
          category: 'OVERRIDE',
          summary: overrideReason?.trim().slice(0, 500) ?? '',
          ruleHint: '',
          sceneOrder: run.sceneId
            ? (row.scenes.find((s) => s.id === run.sceneId)?.sceneOrder ?? null)
            : null,
        },
      })
    }
    return updated
  }

  async recordFeedback(
    userId: string,
    scriptId: string,
    runId: string,
    kind: FeedbackKind,
    findingIndex?: number,
  ) {
    const run = await this.prisma.imageQaRun.findFirst({ where: { id: runId, userId, scriptId } })
    if (!run) throw new NotFoundException('Không tìm thấy kết quả QA.')
    await this.loadScript(userId, scriptId)

    let category = 'GENERAL'
    let summary = ''
    let ruleHint = ''
    let sceneOrder: number | null = null

    if (kind === 'CONFIRMED_ERROR' || kind === 'FALSE_POSITIVE') {
      if (findingIndex == null || findingIndex < 0) {
        throw new BadRequestException('Cần chỉ số finding khi xác nhận lỗi / false positive.')
      }
      const findings = (run.findings as ImageQaFinding[]) ?? []
      const f = findings[findingIndex]
      if (!f) throw new BadRequestException('Finding không hợp lệ.')
      category = f.category
      summary = f.reason.slice(0, 500)
      ruleHint = kind === 'CONFIRMED_ERROR' ? deriveRuleHintFromFinding(f.category, f.reason) : ''
    } else if (kind === 'FIXED_OK') {
      summary = 'Ảnh đã sửa và đạt sau lần QA tiếp theo.'
    }

    if (run.sceneId) {
      const row = await this.loadScript(userId, scriptId)
      sceneOrder = row.scenes.find((s) => s.id === run.sceneId)?.sceneOrder ?? null
    }

    return this.prisma.imageQaFeedback.create({
      data: {
        userId,
        scriptId,
        sourceRunId: runId,
        kind,
        category,
        summary,
        ruleHint,
        sceneOrder,
      },
    })
  }
}