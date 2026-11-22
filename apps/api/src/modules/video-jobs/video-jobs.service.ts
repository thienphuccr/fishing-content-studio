import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, VideoJobStatus } from '@prisma/client'
import fs from 'node:fs/promises'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import type { UploadedClip } from '../footage/clip-upload'
import { FootageService } from '../footage/footage.service'
import {
  DEFAULT_TTS_VOICE,
  MAX_NARRATION_CHARS,
  TTS_ADAPTER,
  hasNarration,
  ttsMaxRetries,
  ttsTimeoutMs,
  type TtsAdapter,
} from '../tts/tts.types'
import { withTtsRetry } from '../tts/tts-retry'
import { buildAssDocument, buildCues } from './ass-subtitles'
import { FfmpegRunner, MAX_NARRATION_DURATION_SEC } from './ffmpeg.runner'
import { VIDEO_JOB_SORT_FIELDS, QueryVideoJobDto } from './dto/query-video-job.dto'
import {
  assertInsideStorage,
  ensureDir,
  footageFile,
  jobDir,
  jobOutputFile,
  jobSubtitlesFile,
  jobVoiceFile,
} from './storage-paths'

const workerId = `video-worker-${process.pid}`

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
    const [data, total] = await this.prisma.$transaction([
      this.prisma.videoJob.findMany({
        where,
        include: { footage: true },
        orderBy: orderByField(query.sort, VIDEO_JOB_SORT_FIELDS, 'createdAt', query.order),
        skip,
        take,
      }),
      this.prisma.videoJob.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.videoJob.findFirst({
      where: { id, userId },
      include: { footage: true },
    })
    if (!row) throw new NotFoundException('Không tìm thấy video job.')
    return row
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
    return this.prisma.videoJob.create({
      data: {
        userId,
        footageAssetId: footage.id,
        overlayText: overlayText?.trim() || 'Fishing Content Studio',
        narration: spoken,
        voiceName: voiceName?.trim() || DEFAULT_TTS_VOICE,
        status: VideoJobStatus.QUEUED,
      },
      include: { footage: true },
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
    return this.prisma.videoJob.findUnique({ where: { id }, include: { footage: true } })
  }

  async renderClaimed(jobId: string) {
    return this.processClaimed(jobId)
  }

  async processClaimed(jobId: string) {
    const job = await this.prisma.videoJob.findUnique({
      where: { id: jobId },
      include: { footage: true },
    })
    if (!job) return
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
      const tts = await withTtsRetry(
        () =>
          this.tts.synthesize({
            text: spoken,
            voiceName: job.voiceName || DEFAULT_TTS_VOICE,
            outputPath: voicePath,
          }),
        { retries: ttsMaxRetries(), timeoutMs: ttsTimeoutMs() },
      )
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
    const files = [jobVoiceFile(userId, jobId), jobSubtitlesFile(userId, jobId), jobOutputFile(userId, jobId)]
    for (const filePath of files) {
      assertInsideStorage(filePath)
      await unlinkRetry(filePath)
    }
    const dir = jobDir(userId, jobId)
    assertInsideStorage(dir)
    await rmdirRetry(dir)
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
}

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
