import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common'
import { ScriptStatus } from '@prisma/client'
import fs from 'node:fs/promises'
import { PrismaService } from '../../database/prisma.service'
import { DEFAULT_IMAGE_HEIGHT, DEFAULT_IMAGE_WIDTH } from '../image-generation/image.types'
import { imageExtFromMime, rasterToPortraitPng } from '../image-generation/image-postprocess'
import {
  assertInsideStorage,
  ensureDir,
  scriptCoverDir,
  scriptCoverFile,
} from '../video-jobs/storage-paths'
import { DeleteTikTokCoverDto } from './dto/delete-tiktok-cover.dto'
import { COVER_STORED_NAME, mapScriptTikTokCover, type ScriptTikTokCoverMeta } from './script-tiktok-cover'
import type { UploadedTikTokCover } from './script-tiktok-cover-upload'

@Injectable()
export class ScriptTikTokCoverService {
  constructor(private readonly prisma: PrismaService) {}

  async getMeta(userId: string, scriptId: string) {
    const script = await this.ownedScript(userId, scriptId)
    return { tiktokCover: mapScriptTikTokCover(scriptId, script) }
  }

  async upload(userId: string, scriptId: string, file: UploadedTikTokCover) {
    if (!file?.path) throw new BadRequestException('Thiếu file ảnh.')
    const script = await this.ownedScript(userId, scriptId)
    this.assertCanManageCover(script.status)

    let png: Buffer
    try {
      const raw = await fs.readFile(file.path)
      const ext = imageExtFromMime(file.mimetype)
      if (ext === '.webp') throw new BadRequestException('Chỉ hỗ trợ ảnh PNG hoặc JPEG.')
      png = await rasterToPortraitPng(raw, ext, DEFAULT_IMAGE_WIDTH, DEFAULT_IMAGE_HEIGHT)
    } catch (error) {
      if (error instanceof BadRequestException) throw error
      const message = error instanceof Error ? error.message : 'Ảnh không hợp lệ.'
      throw new BadRequestException(message)
    } finally {
      await fs.unlink(file.path).catch(() => undefined)
    }

    const dir = scriptCoverDir(userId, scriptId)
    await ensureDir(dir)
    const targetPath = scriptCoverFile(userId, scriptId, COVER_STORED_NAME)
    assertInsideStorage(targetPath)

    if (script.tiktokCoverStoredName && script.tiktokCoverStoredName !== COVER_STORED_NAME) {
      await this.safeUnlink(scriptCoverFile(userId, scriptId, script.tiktokCoverStoredName))
    }

    try {
      await fs.writeFile(targetPath, png)
    } catch {
      await this.safeUnlink(targetPath)
      throw new InternalServerErrorException('Không ghi được ảnh bìa.')
    }

    const now = new Date()
    await this.prisma.script.update({
      where: { id: scriptId },
      data: {
        tiktokCoverStoredName: COVER_STORED_NAME,
        tiktokCoverMimeType: 'image/png',
        tiktokCoverWidth: DEFAULT_IMAGE_WIDTH,
        tiktokCoverHeight: DEFAULT_IMAGE_HEIGHT,
        tiktokCoverSizeBytes: png.length,
        tiktokCoverUpdatedAt: now,
      },
    })

    const payload: ScriptTikTokCoverMeta = mapScriptTikTokCover(scriptId, {
      tiktokCoverStoredName: COVER_STORED_NAME,
      tiktokCoverMimeType: 'image/png',
      tiktokCoverWidth: DEFAULT_IMAGE_WIDTH,
      tiktokCoverHeight: DEFAULT_IMAGE_HEIGHT,
      tiktokCoverSizeBytes: png.length,
      tiktokCoverUpdatedAt: now,
    })!
    return { tiktokCover: payload }
  }

  async remove(userId: string, scriptId: string, dto: DeleteTikTokCoverDto) {
    const script = await this.ownedScript(userId, scriptId)
    this.assertCanManageCover(script.status)
    if (!script.tiktokCoverStoredName) {
      throw new NotFoundException('Chưa có ảnh bìa.')
    }
    await this.safeUnlink(scriptCoverFile(userId, scriptId, script.tiktokCoverStoredName))
    await this.prisma.script.update({
      where: { id: scriptId },
      data: {
        tiktokCoverStoredName: '',
        tiktokCoverMimeType: '',
        tiktokCoverWidth: 0,
        tiktokCoverHeight: 0,
        tiktokCoverSizeBytes: 0,
        tiktokCoverUpdatedAt: null,
      },
    })
    return { ok: true as const, tiktokCover: null }
  }

  async filePath(userId: string, scriptId: string) {
    const script = await this.ownedScript(userId, scriptId)
    if (!script.tiktokCoverStoredName) throw new NotFoundException('Chưa có ảnh bìa.')
    const filePath = scriptCoverFile(userId, scriptId, script.tiktokCoverStoredName)
    assertInsideStorage(filePath)
    try {
      await fs.access(filePath)
    } catch {
      throw new NotFoundException('File ảnh bìa không tồn tại.')
    }
    return { filePath, mimeType: script.tiktokCoverMimeType || 'image/png' }
  }

  private assertCanManageCover(status: ScriptStatus) {
    const allowed = [
      ScriptStatus.DRAFT,
      ScriptStatus.REVIEW,
      ScriptStatus.APPROVED,
      ScriptStatus.PUBLISHED,
    ] as const
    if (!allowed.includes(status as (typeof allowed)[number])) {
      throw new BadRequestException(
        'Chỉ quản lý ảnh bìa TikTok khi kịch bản ở trạng thái Nháp, Đang xem xét, Đã duyệt hoặc Đã đăng.',
      )
    }
  }

  private async ownedScript(userId: string, scriptId: string) {
    const row = await this.prisma.script.findFirst({ where: { id: scriptId, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy kịch bản.')
    return row
  }

  private async safeUnlink(filePath: string) {
    try {
      assertInsideStorage(filePath)
      await fs.unlink(filePath)
    } catch {
      // ignore
    }
  }
}