import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Prisma, ScriptStatus, VideoJobRenderKind, VideoJobStatus } from '@prisma/client'
import fs from 'node:fs/promises'
import path from 'node:path'
import { detectProductionLockDrift, readProductionLock, resolveVideoTitleSnapshot } from '@fcs/shared'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import type { UploadedClip } from '../footage/clip-upload'
import { FootageService } from '../footage/footage.service'
import {
  DEFAULT_TTS_VOICE,
  MAX_NARRATION_CHARS,
  TTS_ADAPTER,
  hasNarration,
  edgeTtsMaxRetries,
  ttsTimeoutMs,
  type TtsAdapter,
} from '../tts/tts.types'
import { paceEdgeAfterSceneTts } from '../tts/tts-pacing'
import { formatEdgeTtsQuotaError, withTtsRetry } from '../tts/tts-retry'
import { loadValidSceneTtsCache, persistSceneTtsCache } from '../tts/tts-scene-cache'
import { ASS_MARGIN_V_WITH_SCENE_OVERLAY, buildAssDocument, buildCues } from './ass-subtitles'
import { resolveScriptBackgroundMusicPath, scriptBackgroundMusicEnabled } from '../../media/script-background-music'
import { FfmpegRunner, MAX_NARRATION_DURATION_SEC } from './ffmpeg.runner'
import { videoTransitionPresetFromDb, videoTransitionPresetToDb } from './video-transition-preset.db'
import { VIDEO_JOB_SORT_FIELDS, QueryVideoJobDto } from './dto/query-video-job.dto'
import {
  assertInsideStorage,
  ensureDir,
  footageFile,
  generatedImageFile,
  jobConcatVideoFile,
  jobDir,
  jobOutputFile,
  jobSceneVoiceFile,
  jobScriptTimingFile,
  jobSubtitlesFile,
  jobVoiceFile,
} from './storage-paths'

const jobMixedAudioFile = (userId: string, jobId: string) =>
  path.join(jobDir(userId, jobId), 'mixed-audio.wav')
const jobSourceAudioFile = (userId: string, jobId: string) =>
  path.join(jobDir(userId, jobId), 'source-audio.wav')
import {
  durationDriftToleranceMs,
  MAX_SCRIPT_RENDER_DURATION_SEC,
  sceneUsesVideoForRender,
  validateScenesForImageRender,
  validateScenesForScriptRender,
} from './script-render'
import {
  buildGlobalCuesFromSceneTts,
  buildSceneEffectiveDurationSec,
  type ScriptTimingPlan,
} from './script-scene-timing'
import { attachScriptPublishInfo } from '../scripts/script-publish'

const workerId = `video-worker-${process.pid}`

const jobInclude = {
  footage: true,
  script: {
    select: {
      id: true,
      title: true,
      ideaId: true,
      status: true,
      idea: { select: { id: true, title: true } },
    },
  },
} as const

@Injectable()
export class VideoJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ffmpeg: FfmpegRunner,
    private readonly footageAssets: FootageService,
    @Inject(TTS_ADAPTER) private readonly tts: TtsAdapter,
  ) {}

  async list(userId: string, query: QueryVideoJobDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.VideoJobWhereInput = { userId }
    if (query.scriptId) {
      where.scriptId = query.scriptId
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.videoJob.findMany({
        where,
        include: jobInclude,
        orderBy: orderByField(query.sort, VIDEO_JOB_SORT_FIELDS, 'createdAt', query.order),
        skip,
        take,
      }),
      this.prisma.videoJob.count({ where }),
    ])
    const rows = data.map((row) => this.mapVideoJobRow(row))
    const enriched = await this.enrichJobsScriptPublish(userId, rows)
    return paginated(enriched, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.videoJob.findFirst({
      where: { id, userId },
      include: jobInclude,
    })
    if (!row) throw new NotFoundException('Không tìm thấy video job.')
    const scriptRenderMeta = await this.readScriptRenderMeta(row)
    const base = this.mapVideoJobRow(row)
    const [enriched] = await this.enrichJobsScriptPublish(userId, [base])
    return scriptRenderMeta ? { ...enriched, scriptRenderMeta } : enriched
  }

  private mapVideoJobRow(row: Prisma.VideoJobGetPayload<{ include: typeof jobInclude }>) {
    return { ...row, transitionPreset: videoTransitionPresetFromDb(row.transitionPreset) }
  }

  private async enrichJobsScriptPublish<T extends ReturnType<VideoJobsService['mapVideoJobRow']>>(
    userId: string,
    jobs: T[],
  ): Promise<T[]> {
    const scriptRows = jobs.flatMap((job) =>
      job.script ? [{ id: job.script.id, status: job.script.status }] : [],
    )
    if (scriptRows.length === 0) return jobs
    const withPublish = await attachScriptPublishInfo(this.prisma, userId, scriptRows)
    const publishByScriptId = new Map(withPublish.map((row) => [row.id, row.publishInfo]))
    return jobs.map((job) => {
      if (!job.script) return job
      return {
        ...job,
        script: {
          ...job.script,
          publishInfo:
            job.script.status === ScriptStatus.PUBLISHED
              ? (publishByScriptId.get(job.script.id) ?? null)
              : null,
        },
      }
    })
  }

  private async readScriptRenderMeta(job: { userId: string; id: string; renderKind: VideoJobRenderKind }) {
    if (job.renderKind !== VideoJobRenderKind.SCRIPT_IMAGES) return null
    const timingPath = jobScriptTimingFile(job.userId, job.id)
    assertInsideStorage(timingPath)
    try {
      const raw = await fs.readFile(timingPath, 'utf8')
      const plan = JSON.parse(raw) as ScriptTimingPlan
      return {
        totalDurationMs: plan.totalDurationMs,
        extendedScenes: plan.extendedScenes,
        sceneCount: plan.scenes.length,
      }
    } catch {
      return null
    }
  }

  async createFromScript(
    userId: string,
    scriptId: string,
    options?: { showSubtitles?: boolean; transitionPreset?: string | null },
  ) {
    const script = await this.prisma.script.findFirst({
      where: { id: scriptId, userId },
      include: {
        idea: { select: { title: true } },
        scenes: {
          orderBy: { sceneOrder: 'asc' },
          include: {
            generatedImage: { select: { id: true, userId: true } },
            footage: {
          select: {
            id: true,
            storedName: true,
            durationMs: true,
            width: true,
            height: true,
            hasAudioStream: true,
          },
        },
          },
        },
      },
    })
    if (!script) throw new NotFoundException('Không tìm thấy kịch bản.')

    const lock = readProductionLock(script.introduction ?? '')
    if (lock) {
      const drift = detectProductionLockDrift(
        lock,
        script.scenes.map((s) => ({
          sceneOrder: s.sceneOrder,
          narration: s.narration,
          screenText: s.screenText,
          visualDescription: s.visualDescription,
          imagePromptEn: s.imagePromptEn,
          duration: s.duration,
        })),
      )
      if (drift.length > 0) {
        const detail = drift.map((d) => `cảnh ${d.sceneOrder}:${d.field}`).join(', ')
        throw new BadRequestException(
          `Snapshot Production Lock v${lock.version} không đồng bộ (${detail}). Khóa lại sau khi sửa — không render tự động.`,
        )
      }
    }

    const check = validateScenesForScriptRender(script.scenes)
    if (!check.ok) throw new BadRequestException(check.message)

    for (const scene of check.scenes) {
      if (scene.generatedImage?.userId && scene.generatedImage.userId !== userId) {
        throw new BadRequestException(`Ảnh cảnh ${scene.sceneOrder} không thuộc tài khoản hiện tại.`)
      }
    }

    const active = await this.prisma.videoJob.findFirst({
      where: {
        userId,
        scriptId,
        status: { in: [VideoJobStatus.QUEUED, VideoJobStatus.SYNTHESIZING, VideoJobStatus.RENDERING] },
      },
    })
    if (active) {
      throw new ConflictException('Đang có job render cho kịch bản này. Vui lòng đợi xong.')
    }

    const videoTitle = resolveVideoTitleSnapshot({
      ideaTitle: script.idea?.title,
      scriptTitle: script.title,
    })

    const showSubtitles = options?.showSubtitles === true
    const transitionPreset = videoTransitionPresetToDb(options?.transitionPreset)

    const created = await this.prisma.videoJob.create({
      data: {
        userId,
        scriptId,
        renderKind: VideoJobRenderKind.SCRIPT_IMAGES,
        videoTitle,
        overlayText: script.title.trim().slice(0, 200) || 'Fishing Content Studio',
        narration: '',
        voiceName: DEFAULT_TTS_VOICE,
        showSubtitles,
        transitionPreset,
        status: VideoJobStatus.QUEUED,
      },
      include: jobInclude,
    })
    return this.mapVideoJobRow(created)
  }

  async create(
    userId: string,
    clip: UploadedClip | undefined,
    overlayText?: string,
    footageId?: string,
    narration?: string,
    voiceName?: string,
  ) {
    const footage = footageId
      ? await this.ownedFootage(userId, footageId, clip)
      : await this.footageAssets.createFromUpload(userId, clip)
    const spoken = (narration ?? '').trim()
    if (spoken.length > MAX_NARRATION_CHARS) {
      throw new BadRequestException(`Lời thoại tối đa ${MAX_NARRATION_CHARS} ký tự.`)
    }
    const videoTitle = resolveVideoTitleSnapshot({ footageName: footage.originalName })

    return this.prisma.videoJob.create({
      data: {
        userId,
        footageAssetId: footage.id,
        renderKind: VideoJobRenderKind.SINGLE_FOOTAGE,
        videoTitle,
        overlayText: overlayText?.trim() || 'Fishing Content Studio',
        narration: spoken,
        voiceName: voiceName?.trim() || DEFAULT_TTS_VOICE,
        status: VideoJobStatus.QUEUED,
      },
      include: jobInclude,
    })
  }

  private async ownedFootage(userId: string, footageId: string, clip?: UploadedClip) {
    if (clip?.path) await safeUnlink(clip.path)
    return this.footageAssets.getOwned(userId, footageId)
  }

  async recoverInterrupted() {
    await this.prisma.videoJob.updateMany({
      where: { status: { in: [VideoJobStatus.SYNTHESIZING, VideoJobStatus.RENDERING] } },
      data: {
        status: VideoJobStatus.QUEUED,
        workerId: null,
        claimedAt: null,
        lastError: 'Job bị gián đoạn khi worker khởi động lại và đã được xếp hàng lại.',
      },
    })
  }

  async claimNext() {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      WITH next AS (
        SELECT id, narration
        FROM "VideoJob"
        WHERE status = CAST('QUEUED' AS "VideoJobStatus")
        ORDER BY "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE "VideoJob" AS job
        SET
        status = CASE
          WHEN job."renderKind" = CAST('SCRIPT_IMAGES' AS "VideoJobRenderKind")
            THEN CAST('SYNTHESIZING' AS "VideoJobStatus")
          WHEN BTRIM(COALESCE(next.narration, '')) <> '' THEN CAST('SYNTHESIZING' AS "VideoJobStatus")
          ELSE CAST('RENDERING' AS "VideoJobStatus")
        END,
        "workerId" = ${workerId},
        "claimedAt" = NOW(),
        "startedAt" = NOW(),
        attempts = job.attempts + 1,
        "updatedAt" = NOW()
      FROM next
      WHERE job.id = next.id
      RETURNING job.id
    `)
    const id = rows[0]?.id
    if (!id) return null
    return this.prisma.videoJob.findUnique({ where: { id }, include: jobInclude })
  }

  async renderClaimed(jobId: string) {
    return this.processClaimed(jobId)
  }

  async processClaimed(jobId: string) {
    const job = await this.prisma.videoJob.findUnique({
      where: { id: jobId },
      include: jobInclude,
    })
    if (!job) return
    if (job.renderKind === VideoJobRenderKind.SCRIPT_IMAGES) {
      if (job.status === VideoJobStatus.SYNTHESIZING) {
        await this.synthesizeScriptImagesTts(job.id)
      }
      const afterTts = await this.prisma.videoJob.findUnique({ where: { id: job.id } })
      if (afterTts?.status === VideoJobStatus.RENDERING) {
        await this.renderScriptImagesJob(job.id)
      }
      return
    }
    if (job.status === VideoJobStatus.SYNTHESIZING) {
      await this.synthesizeThenRender(job.id)
      return
    }
    if (job.status === VideoJobStatus.RENDERING) {
      await this.renderOverlayJob(job.id)
    }
  }

  private async synthesizeThenRender(jobId: string) {
    const job = await this.prisma.videoJob.findUnique({
      where: { id: jobId },
      include: { footage: true },
    })
    if (!job || job.status !== VideoJobStatus.SYNTHESIZING) return
    if (!job.footage) {
      await this.markFailed(job.id, new Error('Job SINGLE_FOOTAGE thiếu clip nguồn.'))
      return
    }
    try {
      if (!hasNarration(job.narration)) {
        throw new Error('Job SYNTHESIZING nhưng không có lời thoại.')
      }
      await ensureDir(jobDir(job.userId, job.id))
      const voicePath = jobVoiceFile(job.userId, job.id)
      const assPath = jobSubtitlesFile(job.userId, job.id)
      const output = jobOutputFile(job.userId, job.id)
      assertInsideStorage(voicePath)
      assertInsideStorage(assPath)
      assertInsideStorage(output)

      const spoken = job.narration.trim()
      const voiceName = job.voiceName || DEFAULT_TTS_VOICE
      let tts = await loadValidSceneTtsCache(voicePath, spoken, voiceName)
      if (!tts) {
        tts = await withTtsRetry(
          () =>
            this.tts.synthesize({
              text: spoken,
              voiceName,
              outputPath: voicePath,
            }),
          { retries: edgeTtsMaxRetries(), timeoutMs: ttsTimeoutMs() },
        )
        await persistSceneTtsCache(voicePath, spoken, voiceName, tts)
      }
      if (tts.durationMs > MAX_NARRATION_DURATION_SEC * 1000) {
        throw new Error(`Audio TTS vượt ${MAX_NARRATION_DURATION_SEC} giây.`)
      }
      if (!tts.words.length) {
        throw new Error('TTS không trả WordBoundary. Không giả lập timestamps.')
      }
      const cues = buildCues(tts.words, tts.durationMs)
      await fs.writeFile(assPath, buildAssDocument(cues), 'utf8')
      await this.prisma.videoJob.update({
        where: { id: job.id },
        data: {
          status: VideoJobStatus.RENDERING,
          audioDurationMs: tts.durationMs,
          lastError: '',
          workerId,
        },
      })
      await this.ffmpeg.assertAvailable()
      await this.ffmpeg.assertLibass()
      const input = footageFile(job.userId, job.footage.id, job.footage.storedName)
      assertInsideStorage(input)
      await fs.access(input)
      await this.ffmpeg.renderNarrationMp4({
        footagePath: input,
        voicePath,
        assPath,
        outputPath: output,
        durationMs: tts.durationMs,
      })
      await this.assertNarrationOutput(output)
      await this.prisma.videoJob.update({
        where: { id: job.id },
        data: {
          status: VideoJobStatus.PREVIEW_READY,
          lastError: '',
          finishedAt: new Date(),
          workerId,
        },
      })
    } catch (error) {
      await this.markFailed(job.id, error)
    }
  }

  private async renderOverlayJob(jobId: string) {
    const job = await this.prisma.videoJob.findUnique({
      where: { id: jobId },
      include: { footage: true },
    })
    if (!job || job.status !== VideoJobStatus.RENDERING) return
    if (hasNarration(job.narration)) {
      await this.markFailed(job.id, new Error('Job RENDERING có lời thoại nhưng thiếu bước TTS.'))
      return
    }
    if (!job.footage) {
      await this.markFailed(job.id, new Error('Job SINGLE_FOOTAGE thiếu clip nguồn.'))
      return
    }
    try {
      await this.ffmpeg.assertAvailable()
      const input = footageFile(job.userId, job.footage.id, job.footage.storedName)
      assertInsideStorage(input)
      await fs.access(input)
      const output = jobOutputFile(job.userId, job.id)
      await ensureDir(jobDir(job.userId, job.id))
      await this.ffmpeg.renderVerticalMp4(input, output, job.overlayText)
      const probe = await this.ffmpeg.probe(output)
      if (probe.width !== 1080 || probe.height !== 1920) {
        throw new Error(`Output không đúng 1080×1920 (nhận ${probe.width}×${probe.height}).`)
      }
      await this.prisma.videoJob.update({
        where: { id: job.id },
        data: {
          status: VideoJobStatus.PREVIEW_READY,
          lastError: '',
          finishedAt: new Date(),
          workerId,
        },
      })
    } catch (error) {
      await this.markFailed(job.id, error)
    }
  }

  private async loadOwnedScriptScenes(job: { userId: string; scriptId: string | null }) {
    if (!job.scriptId) {
      throw new Error('Job SCRIPT_IMAGES thiếu scriptId.')
    }
    const scenes = await this.prisma.scriptScene.findMany({
      where: { scriptId: job.scriptId, script: { userId: job.userId } },
      orderBy: { sceneOrder: 'asc' },
      include: {
        generatedImage: true,
        footage: {
          select: {
            id: true,
            storedName: true,
            durationMs: true,
            width: true,
            height: true,
            hasAudioStream: true,
          },
        },
      },
    })
    const check = validateScenesForScriptRender(scenes)
    if (!check.ok) throw new Error(check.message)
    for (const scene of scenes) {
      if (!sceneUsesVideoForRender(scene) && scene.generatedImage && scene.generatedImage.userId !== job.userId) {
        throw new Error(`Ảnh cảnh ${scene.sceneOrder} không thuộc user job.`)
      }
    }
    return scenes
  }

  private async synthesizeScriptImagesTts(jobId: string) {
    const job = await this.prisma.videoJob.findUnique({ where: { id: jobId } })
    if (!job || job.renderKind !== VideoJobRenderKind.SCRIPT_IMAGES) return
    if (job.status !== VideoJobStatus.SYNTHESIZING) return

    try {
      const scenes = await this.loadOwnedScriptScenes(job)
      const workDir = jobDir(job.userId, job.id)
      const assPath = jobSubtitlesFile(job.userId, job.id)
      const timingPath = jobScriptTimingFile(job.userId, job.id)
      await ensureDir(workDir)

      const globalCues: ReturnType<typeof buildGlobalCuesFromSceneTts> = []
      const plan: ScriptTimingPlan['scenes'] = []
      const extendedScenes: number[] = []
      let offsetMs = 0

      for (let sceneIndex = 0; sceneIndex < scenes.length; sceneIndex += 1) {
        const scene = scenes[sceneIndex]!
        const baseDurationSec = scene.duration
        const narration = scene.narration.trim()
        let effectiveSec = baseDurationSec
        let voiceFile: string | null = null

        if (hasNarration(narration)) {
          if (narration.length > MAX_NARRATION_CHARS) {
            throw new Error(`Cảnh ${scene.sceneOrder}: lời thoại vượt ${MAX_NARRATION_CHARS} ký tự.`)
          }
          const voicePath = jobSceneVoiceFile(job.userId, job.id, scene.sceneOrder)
          assertInsideStorage(voicePath)
          const voiceName = job.voiceName || DEFAULT_TTS_VOICE
          let tts
          try {
            const cached = await loadValidSceneTtsCache(voicePath, narration, voiceName)
            if (cached) {
              tts = cached
            } else {
              tts = await withTtsRetry(
                () =>
                  this.tts.synthesize({
                    text: narration,
                    voiceName,
                    outputPath: voicePath,
                  }),
                { retries: edgeTtsMaxRetries(), timeoutMs: ttsTimeoutMs() },
              )
              await persistSceneTtsCache(voicePath, narration, voiceName, tts)
            }
          } catch (error) {
            throw formatEdgeTtsQuotaError(error, `Cảnh ${scene.sceneOrder} TTS lỗi:`)
          }
          if (!tts.words.length) {
            throw new Error(`Cảnh ${scene.sceneOrder}: TTS không trả WordBoundary.`)
          }
          const isLastScene = sceneIndex === scenes.length - 1
          effectiveSec = buildSceneEffectiveDurationSec(baseDurationSec, tts.durationMs, {
            words: tts.words,
            isLastScene,
          })
          if (tts.durationMs / 1000 > baseDurationSec) extendedScenes.push(scene.sceneOrder)
          const sceneCapMs = offsetMs + Math.round(effectiveSec * 1000)
          globalCues.push(...buildGlobalCuesFromSceneTts(tts.words, offsetMs, tts.durationMs, sceneCapMs))
          voiceFile = path.basename(voicePath)
          await paceEdgeAfterSceneTts(scenes, sceneIndex)
        }

        plan.push({
          sceneOrder: scene.sceneOrder,
          durationSec: effectiveSec,
          offsetMs,
          voiceFile,
          hasNarration: Boolean(voiceFile),
          baseDurationSec,
        })
        offsetMs += Math.round(effectiveSec * 1000)
      }

      const totalSec = plan.reduce((sum, row) => sum + row.durationSec, 0)
      if (totalSec > MAX_SCRIPT_RENDER_DURATION_SEC) {
        throw new Error(`Tổng thời lượng sau TTS ${totalSec.toFixed(1)}s vượt ${MAX_SCRIPT_RENDER_DURATION_SEC}s.`)
      }

      await fs.writeFile(
        assPath,
        buildAssDocument(globalCues, { marginV: ASS_MARGIN_V_WITH_SCENE_OVERLAY }),
        'utf8',
      )
      const timing: ScriptTimingPlan = { totalDurationMs: offsetMs, extendedScenes, scenes: plan }
      await fs.writeFile(timingPath, JSON.stringify(timing), 'utf8')

      await this.prisma.videoJob.update({
        where: { id: job.id },
        data: {
          status: VideoJobStatus.RENDERING,
          audioDurationMs: offsetMs,
          lastError: '',
          workerId,
        },
      })
    } catch (error) {
      await this.markFailed(job.id, error)
    }
  }

  private async renderScriptImagesJob(jobId: string) {
    const job = await this.prisma.videoJob.findUnique({ where: { id: jobId } })
    if (!job || job.renderKind !== VideoJobRenderKind.SCRIPT_IMAGES) return
    if (job.status !== VideoJobStatus.RENDERING) return

    const workDir = jobDir(job.userId, job.id)
    const output = jobOutputFile(job.userId, job.id)
    const concatVideo = jobConcatVideoFile(job.userId, job.id)
    const voiceFull = jobVoiceFile(job.userId, job.id)
    const assPath = jobSubtitlesFile(job.userId, job.id)
    const timingPath = jobScriptTimingFile(job.userId, job.id)
    const videoSegments: string[] = []
    const audioSegments: string[] = []
    const sourceAudioSegments: string[] = []
    const videoList = path.join(workDir, 'concat-video.txt')
    const audioList = path.join(workDir, 'concat-audio.txt')
    const sourceAudioList = path.join(workDir, 'concat-source-audio.txt')
    const mixedAudio = jobMixedAudioFile(job.userId, job.id)
    const sourceAudioFull = jobSourceAudioFile(job.userId, job.id)
    const tempPaths: string[] = [videoList, audioList, sourceAudioList, concatVideo, mixedAudio, sourceAudioFull]

    try {
      const scenes = await this.loadOwnedScriptScenes(job)
      const timingRaw = await fs.readFile(timingPath, 'utf8')
      const timing = JSON.parse(timingRaw) as ScriptTimingPlan
      if (timing.scenes.length !== scenes.length) {
        throw new Error('Timing không khớp số cảnh.')
      }

      await this.ffmpeg.assertAvailable()
      if (job.showSubtitles) {
        await this.ffmpeg.assertLibass()
        await fs.access(assPath)
      }
      await ensureDir(workDir)

      const preset = videoTransitionPresetFromDb(job.transitionPreset)
      const contentDurations = timing.scenes
        .sort((a, b) => a.sceneOrder - b.sceneOrder)
        .map((row) => row.durationSec)
      const anySourceAudio = scenes.some(
        (s) =>
          sceneUsesVideoForRender(s) &&
          s.keepFootageAudio &&
          s.footage?.id &&
          s.footage.hasAudioStream !== false,
      )
      const musicPath = scriptBackgroundMusicEnabled() ? resolveScriptBackgroundMusicPath() : null

      for (let sceneIndex = 0; sceneIndex < scenes.length; sceneIndex++) {
        const scene = scenes[sceneIndex]!
        const entry = timing.scenes.find((row) => row.sceneOrder === scene.sceneOrder)
        if (!entry) throw new Error(`Thiếu timing cảnh ${scene.sceneOrder}.`)
        const segmentPath = path.join(workDir, `scene-${scene.sceneOrder}.mp4`)
        const audioPath = path.join(workDir, `scene-${scene.sceneOrder}-audio.wav`)
        assertInsideStorage(segmentPath)
        assertInsideStorage(audioPath)

        if (sceneUsesVideoForRender(scene)) {
          const foot = scene.footage!
          const videoPath = footageFile(job.userId, foot.id, foot.storedName)
          assertInsideStorage(videoPath)
          await fs.access(videoPath)
          const sourceDurationSec = Math.max(0.05, (foot.durationMs ?? 0) / 1000)
          await this.ffmpeg.renderScriptSceneFootageSegment({
            videoPath,
            outputPath: segmentPath,
            contentDurationSec: entry.durationSec,
            sourceDurationSec,
            sceneIndex,
            sceneCount: scenes.length,
            preset,
            jobSeed: job.id,
          })
        } else {
          const image = scene.generatedImage!
          const imagePath = generatedImageFile(job.userId, image.id, image.storedName)
          assertInsideStorage(imagePath)
          await fs.access(imagePath)
          await this.ffmpeg.renderScriptSceneVideoSegment({
            imagePath,
            outputPath: segmentPath,
            contentDurationSec: entry.durationSec,
            sceneIndex,
            sceneCount: scenes.length,
            preset,
            jobSeed: job.id,
          })
        }
        videoSegments.push(segmentPath)
        tempPaths.push(segmentPath)

        const voicePath = entry.voiceFile
          ? path.join(workDir, entry.voiceFile)
          : undefined
        if (voicePath) {
          assertInsideStorage(voicePath)
          await fs.access(voicePath)
        }
        await this.ffmpeg.renderSceneAudioSegment({
          voicePath,
          durationSec: entry.durationSec,
          outputPath: audioPath,
        })
        audioSegments.push(audioPath)
        tempPaths.push(audioPath)

        if (anySourceAudio) {
          const sourceAudioPath = path.join(workDir, `scene-${scene.sceneOrder}-source-audio.wav`)
          assertInsideStorage(sourceAudioPath)
          const useSourceAudio =
            sceneUsesVideoForRender(scene) &&
            scene.keepFootageAudio &&
            scene.footage?.id &&
            scene.footage.hasAudioStream !== false
          if (useSourceAudio) {
            const foot = scene.footage!
            const videoPath = footageFile(job.userId, foot.id, foot.storedName)
            assertInsideStorage(videoPath)
            const sourceDurationSec = Math.max(0.05, (foot.durationMs ?? 0) / 1000)
            await this.ffmpeg.renderFootageSceneSourceAudioSegment({
              videoPath,
              durationSec: entry.durationSec,
              sourceDurationSec,
              volumePercent: scene.footageAudioVolumePercent ?? 20,
              outputPath: sourceAudioPath,
            })
          } else {
            await this.ffmpeg.renderSceneAudioSegment({
              durationSec: entry.durationSec,
              outputPath: sourceAudioPath,
            })
          }
          sourceAudioSegments.push(sourceAudioPath)
          tempPaths.push(sourceAudioPath)
        }
      }

      await this.ffmpeg.concatScriptSceneVideos({
        segmentPaths: videoSegments,
        contentDurationsSec: contentDurations,
        preset,
        jobSeed: job.id,
        listPath: videoList,
        outputPath: concatVideo,
      })
      await this.ffmpeg.concatAudioWav(audioSegments, audioList, voiceFull)

      const totalDurationSec = timing.totalDurationMs / 1000
      let muxVoicePath = voiceFull
      if (musicPath || anySourceAudio) {
        if (anySourceAudio) {
          await this.ffmpeg.concatAudioWav(sourceAudioSegments, sourceAudioList, sourceAudioFull)
        }
        await this.ffmpeg.mixScriptRenderAudioWav({
          voicePath: voiceFull,
          musicPath,
          sourceMixPath: anySourceAudio ? sourceAudioFull : null,
          durationSec: totalDurationSec,
          outputPath: mixedAudio,
        })
        muxVoicePath = mixedAudio
      }

      await this.ffmpeg.muxScriptImagesNarrationMp4({
        videoPath: concatVideo,
        voicePath: muxVoicePath,
        assPath,
        outputPath: output,
        durationMs: timing.totalDurationMs,
        burnSubtitles: job.showSubtitles,
      })

      const hasNarrationTrack = timing.scenes.some((row) => row.hasNarration)
      if (hasNarrationTrack) {
        await this.assertScriptNarrationOutput(output, timing.totalDurationMs, timing.scenes.length)
      } else {
        await this.assertScriptImagesOutput(output, timing.totalDurationMs, timing.scenes.length)
      }
      await this.cleanupScriptRenderTemp(tempPaths)

      await this.prisma.videoJob.update({
        where: { id: job.id },
        data: {
          status: VideoJobStatus.PREVIEW_READY,
          lastError: '',
          finishedAt: new Date(),
          workerId,
        },
      })
    } catch (error) {
      await this.cleanupScriptRenderTemp(tempPaths)
      await this.markFailed(job.id, error)
    }
  }

  private async assertScriptNarrationOutput(output: string, expectedDurationMs: number, sceneCount: number) {
    await this.assertScriptImagesOutput(output, expectedDurationMs, sceneCount, true)
    const audio = await this.ffmpeg.probeAudio(output)
    if (audio.codec !== 'aac') {
      throw new Error(`Output không có AAC (nhận ${audio.codec || 'không có audio'}).`)
    }
  }

  private async assertScriptImagesOutput(
    output: string,
    expectedDurationMs: number,
    sceneCount: number,
    withTts = false,
  ) {
    const probe = await this.ffmpeg.probe(output)
    if (probe.width !== 1080 || probe.height !== 1920) {
      throw new Error(`Output không đúng 1080×1920 (nhận ${probe.width}×${probe.height}).`)
    }
    if (probe.codec && probe.codec !== 'h264') {
      throw new Error(`Output không dùng H.264 (nhận ${probe.codec}).`)
    }
    if (probe.pixFmt && probe.pixFmt !== 'yuv420p') {
      throw new Error(`Output không dùng yuv420p (nhận ${probe.pixFmt}).`)
    }
    const fps = probe.frameRate ?? 0
    if (Math.abs(fps - 30) > 0.6) {
      throw new Error(`Output không ~30fps (nhận ${fps.toFixed(2)}).`)
    }
    const tolerance = durationDriftToleranceMs(sceneCount, withTts)
    const drift = Math.abs(probe.durationMs - expectedDurationMs)
    if (drift > tolerance) {
      throw new Error(
        `Thời lượng output lệch ${drift}ms (kỳ vọng ${expectedDurationMs}ms, ngưỡng ${tolerance}ms).`,
      )
    }
  }

  private async cleanupScriptRenderTemp(paths: string[]) {
    for (const filePath of paths) {
      assertInsideStorage(filePath)
      await unlinkRetry(filePath)
    }
  }

  private async assertNarrationOutput(output: string) {
    const probe = await this.ffmpeg.probe(output)
    if (probe.width !== 1080 || probe.height !== 1920) {
      throw new Error(`Output không đúng 1080×1920 (nhận ${probe.width}×${probe.height}).`)
    }
    if (probe.codec && probe.codec !== 'h264') {
      throw new Error(`Output không dùng H.264 (nhận ${probe.codec}).`)
    }
    const audio = await this.ffmpeg.probeAudio(output)
    if (audio.codec !== 'aac') {
      throw new Error(`Output không có AAC (nhận ${audio.codec || 'không có audio'}).`)
    }
  }

  private async markFailed(jobId: string, error: unknown) {
    const message = error instanceof Error ? error.message : 'Không render được video.'
    const job = await this.prisma.videoJob.update({
      where: { id: jobId },
      data: {
        status: VideoJobStatus.FAILED,
        lastError: message.slice(0, 2000),
        finishedAt: new Date(),
      },
    })
    await this.cleanupFailedArtifacts(job.userId, job.id)
  }

  private async cleanupFailedArtifacts(userId: string, jobId: string) {
    await this.removeJobStorage(userId, jobId)
  }

  async outputPath(userId: string, id: string) {
    const job = await this.get(userId, id)
    if (job.status !== VideoJobStatus.PREVIEW_READY) {
      throw new NotFoundException('Video chưa sẵn sàng để xem.')
    }
    const filePath = jobOutputFile(userId, job.id)
    assertInsideStorage(filePath)
    try {
      await fs.access(filePath)
    } catch {
      throw new NotFoundException('Không tìm thấy file MP4.')
    }
    return filePath
  }

  async remove(userId: string, id: string) {
    const job = await this.prisma.videoJob.findFirst({ where: { id, userId } })
    if (!job) throw new NotFoundException('Không tìm thấy video job.')
    if (ACTIVE_VIDEO_JOB_STATUSES.has(job.status)) {
      throw new ConflictException('Không xóa được video đang xử lý. Vui lòng đợi hoàn tất hoặc thất bại.')
    }
    await this.removeJobStorage(userId, job.id)
    await this.prisma.videoJob.delete({ where: { id: job.id } })
    return { ok: true as const }
  }

  private async removeJobStorage(userId: string, jobId: string) {
    const dir = jobDir(userId, jobId)
    assertInsideStorage(dir)
    try {
      await fs.rm(dir, { recursive: true, force: true })
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') return
      throw error
    }
  }
}

const ACTIVE_VIDEO_JOB_STATUSES = new Set<VideoJobStatus>([
  VideoJobStatus.QUEUED,
  VideoJobStatus.SYNTHESIZING,
  VideoJobStatus.RENDERING,
])

async function safeUnlink(filePath: string) {
  try {
    await fs.unlink(filePath)
  } catch {
    // ignore temp cleanup
  }
}

async function unlinkRetry(filePath: string) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      await fs.unlink(filePath)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') return
      if ((code === 'EBUSY' || code === 'EPERM') && attempt < 6) {
        await delay(80)
        continue
      }
      return
    }
  }
}

async function rmdirRetry(dir: string) {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      await fs.rmdir(dir)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') return
      if ((code === 'ENOTEMPTY' || code === 'EBUSY' || code === 'EPERM') && attempt < 4) {
        await delay(80)
        continue
      }
      return
    }
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
