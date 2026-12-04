import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import { FfmpegRunner } from '../video-jobs/ffmpeg.runner'
import { assertInsideStorage, ensureDir, footageDir, footageFile } from '../video-jobs/storage-paths'
import { FOOTAGE_SORT_FIELDS, QueryFootageDto } from './dto/query-footage.dto'
import { extensionForFormat, normalizeFormat, sniffVideoContainer } from './video-sniff'
import type { UploadedClip } from './clip-upload'

@Injectable()
export class FootageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ffmpeg: FfmpegRunner,
  ) {}

  async list(userId: string, query: QueryFootageDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const search = query.search?.trim()
    const where: Prisma.FootageAssetWhereInput = {
      userId,
      ...(search ? { originalName: { contains: search, mode: 'insensitive' } } : {}),
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.footageAsset.findMany({
        where,
        include: { _count: { select: { jobs: true } } },
        orderBy: orderByField(query.sort, FOOTAGE_SORT_FIELDS, 'createdAt', query.order),
        skip,
        take,
      }),
      this.prisma.footageAsset.count({ where }),
    ])
    return paginated(
      rows.map(({ _count, ...row }) => ({ ...row, jobCount: _count.jobs })),
      total,
      page,
      limit,
    )
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.footageAsset.findFirst({
      where: { id, userId },
      include: { _count: { select: { jobs: true } } },
    })
    if (!row) throw new NotFoundException('Không tìm thấy clip.')
    const { _count, ...footage } = row
    return { ...footage, jobCount: _count.jobs }
  }

  async getOwned(userId: string, id: string) {
    const row = await this.prisma.footageAsset.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy clip.')
    return row
  }

  /** Một lần / clip — lưu hasAudioStream để UI và renderer. */
  async ensureAudioMetaProbed(userId: string, id: string) {
    const row = await this.getOwned(userId, id)
    if (row.audioMetaProbed) return row
    const filePath = footageFile(userId, row.id, row.storedName)
    assertInsideStorage(filePath)
    let hasAudioStream = false
    try {
      await fs.access(filePath)
      const audio = await this.ffmpeg.probeAudio(filePath)
      hasAudioStream = Boolean(audio.codec?.trim())
    } catch {
      hasAudioStream = false
    }
    return this.prisma.footageAsset.update({
      where: { id: row.id },
      data: { hasAudioStream, audioMetaProbed: true },
    })
  }

  async createFromUpload(userId: string, clip: UploadedClip | undefined) {
    if (!clip?.path) throw new BadRequestException('Cần chọn clip câu cá để tải lên.')
    try {
      const sniffed = await sniffVideoContainer(clip.path)
      if (!sniffed) {
        throw new BadRequestException('File không phải video hỗ trợ. Dùng MP4, MOV, MKV hoặc WebM.')
      }
      let probe
      try {
        probe = await this.ffmpeg.probe(clip.path)
      } catch {
        throw new BadRequestException('Không đọc được metadata video. Hãy dùng clip câu cá thật.')
      }
      const format = normalizeFormat(probe.formatName, sniffed)
      if (!format) {
        throw new BadRequestException('Định dạng clip không hỗ trợ. Dùng MP4, MOV, MKV hoặc WebM.')
      }
      const ext = extensionForFormat(format)
      const assetId = randomUUID()
      const storedName = `source${ext}`
      const dest = footageFile(userId, assetId, storedName)
      await ensureDir(path.dirname(dest))
      await fs.copyFile(clip.path, dest)
      const stat = await fs.stat(dest)
      const audioProbe = await this.ffmpeg.probeAudio(dest).catch(() => null)
      const hasAudioStream = Boolean(audioProbe?.codec)
      return this.prisma.footageAsset.create({
        data: {
          id: assetId,
          userId,
          originalName: path.basename(clip.originalname || `clip${ext}`).slice(0, 200),
          storedName,
          format,
          sizeBytes: Number.isFinite(stat.size) ? stat.size : clip.size || 0,
          width: probe.width,
          height: probe.height,
          durationMs: probe.durationMs,
          hasAudioStream,
          audioMetaProbed: true,
        },
      })
    } finally {
      await safeUnlink(clip.path)
    }
  }

  async remove(userId: string, id: string) {
    const footage = await this.getOwned(userId, id)
    const dir = footageDir(userId, footage.id)
    assertInsideStorage(dir)
    await this.prisma.$transaction(async (tx) => {
      const jobs = await tx.videoJob.count({ where: { footageAssetId: footage.id } })
      if (jobs > 0) {
        throw new ConflictException('Không xóa được clip đang được video job sử dụng.')
      }
      await tx.footageAsset.delete({ where: { id: footage.id } })
    })
    await fs.rm(dir, { recursive: true, force: true })
    return { ok: true }
  }
}

async function safeUnlink(filePath: string) {
  try {
    await fs.unlink(filePath)
  } catch {
    // temp cleanup
  }
}
