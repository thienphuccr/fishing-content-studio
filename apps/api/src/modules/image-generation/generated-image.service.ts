import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import fs from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PrismaService } from '../../database/prisma.service'
import {
  assertInsideStorage,
  ensureDir,
  generatedImageDir,
  generatedImageFile,
} from '../video-jobs/storage-paths'
import {
  IMAGE_MAX_GENERATIONS_PER_SCENE,
  IMAGE_MAX_PER_SCRIPT_PER_DAY,
  DEFAULT_IMAGE_HEIGHT,
  DEFAULT_IMAGE_WIDTH,
} from './image.types'
import { createImageAdapter } from './image.factory'
import { mapGeminiImageErrorToHttpException } from './gemini-image-error'
import { imageExtFromMime, rasterToPortraitPng } from './image-postprocess'
import type { UploadedSceneImage } from './scene-image-upload'
import { assertSceneHasImageFields, buildSceneImagePrompt, buildSceneImagePromptForGemini } from './scene-image-prompt'
import {
  geminiImageModel,
  resolveSceneImageProvider,
  storedProviderLabel,
  type SceneImageProvider,
} from './scene-image-providers'
import { buildSceneTextOverlayCopy } from './scene-image-text-content'
import { applySceneTextOverlayToPng } from './scene-image-text-overlay'
import {
  assertCanDeleteSceneImage,
  assertImageBelongsToScene,
  assertImageFound,
} from './scene-image-access'

const STORED_NAME = 'image.png'

export const generatedImageEmbed = {
  select: {
    id: true,
    sceneId: true,
    prompt: true,
    mimeType: true,
    width: true,
    height: true,
    provider: true,
    variant: true,
    createdAt: true,
  },
} as const

export type GeneratedImageRow = {
  id: string
  prompt: string
  mimeType: string
  width: number
  height: number
  provider: string
  variant: number
  createdAt: Date
}

export function withImagePreviewUrl<T extends { id: string } | null | undefined>(row: T) {
  if (!row) return null
  return { ...row, previewUrl: `/generated-images/${row.id}/file` }
}

@Injectable()
export class GeneratedImageService {
  private readonly logger = new Logger(GeneratedImageService.name)

  constructor(private readonly prisma: PrismaService) {}

  async listForScene(userId: string, scriptId: string, sceneId: string) {
    const scene = await this.prisma.scriptScene.findFirst({
      where: { id: sceneId, scriptId, script: { userId } },
    })
    if (!scene) throw new NotFoundException('Không tìm thấy cảnh.')

  const rows = await this.prisma.generatedImageAsset.findMany({
      where: {
        userId,
        scriptId,
        OR: [{ sceneId }, ...(scene.generatedImageAssetId ? [{ id: scene.generatedImageAssetId, sceneId: null }] : [])],
      },
      orderBy: [{ variant: 'desc' }, { createdAt: 'desc' }],
      select: generatedImageEmbed.select,
    })
    return rows.map((row) => withImagePreviewUrl(row))
  }

  async deleteFromScene(userId: string, scriptId: string, sceneId: string, imageId: string) {
    const scene = await this.prisma.scriptScene.findFirst({
      where: { id: sceneId, scriptId, script: { userId } },
    })
    if (!scene) throw new NotFoundException('Không tìm thấy cảnh.')

    const asset = assertImageFound(
      await this.prisma.generatedImageAsset.findFirst({ where: { id: imageId, userId, scriptId } }),
    )
    assertImageBelongsToScene(asset, scene)

    const otherRefs = await this.prisma.scriptScene.count({
      where: { generatedImageAssetId: imageId, NOT: { id: sceneId } },
    })
    assertCanDeleteSceneImage(asset, scene, otherRefs)

    const filePath = generatedImageFile(userId, asset.id, asset.storedName)
    assertInsideStorage(filePath)
    try {
      await fs.unlink(filePath)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không xóa được file ảnh.'
      throw new InternalServerErrorException(`Xóa file ảnh thất bại: ${message}`)
    }

    try {
      await this.prisma.generatedImageAsset.delete({ where: { id: asset.id } })
    } catch (error) {
      this.logger.error(`delete scene image row failed after unlink: ${imageId}`, error)
      throw new InternalServerErrorException('Đã xóa file nhưng không đồng bộ được metadata — liên hệ hỗ trợ.')
    }
    return { ok: true as const }
  }

  async assertAssetSelectableByScene(userId: string, scriptId: string, sceneId: string, assetId: string) {
    const scene = await this.prisma.scriptScene.findFirst({ where: { id: sceneId, scriptId, script: { userId } } })
    if (!scene) throw new NotFoundException('Không tìm thấy cảnh.')
    const asset = assertImageFound(
      await this.prisma.generatedImageAsset.findFirst({ where: { id: assetId, userId, scriptId } }),
    )
    assertImageBelongsToScene(asset, scene)
    if (asset.sceneId && asset.sceneId !== sceneId) {
      throw new ConflictException('Ảnh không thuộc cảnh này.')
    }
    if (!asset.sceneId && scene.generatedImageAssetId !== assetId) {
      throw new ConflictException('Ảnh legacy chưa gán cảnh — không chọn được.')
    }
    return asset
  }

  async filePath(userId: string, id: string) {
    const row = await this.prisma.generatedImageAsset.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy ảnh.')
    const filePath = assertInsideStorage(generatedImageFile(userId, row.id, row.storedName))
    try {
      await fs.access(filePath)
    } catch {
      throw new NotFoundException('File ảnh không tồn tại.')
    }
    return { filePath, mimeType: row.mimeType }
  }

  async uploadForScene(userId: string, scriptId: string, sceneId: string, file: UploadedSceneImage) {
    if (!file?.path) throw new BadRequestException('Thiếu file ảnh.')
    const scene = await this.prisma.scriptScene.findFirst({
      where: { id: sceneId, scriptId, script: { userId } },
      include: { generatedImage: true },
    })
    if (!scene) throw new NotFoundException('Không tìm thấy cảnh.')

    await this.assertImageQuota(userId, scriptId, sceneId)

    const variant = await this.nextVariantForScene(sceneId)
    const assetId = randomUUID()
    await ensureDir(generatedImageDir(userId, assetId))
    const filePath = generatedImageFile(userId, assetId, STORED_NAME)

    let png: Buffer
    try {
      const raw = await fs.readFile(file.path)
      const ext = imageExtFromMime(file.mimetype)
      png = await rasterToPortraitPng(raw, ext, DEFAULT_IMAGE_WIDTH, DEFAULT_IMAGE_HEIGHT)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ảnh không hợp lệ.'
      throw new BadRequestException(message)
    } finally {
      await fs.unlink(file.path).catch(() => undefined)
    }

    try {
      await fs.writeFile(filePath, png)
    } catch {
      await this.safeUnlink(filePath)
      throw new InternalServerErrorException('Không ghi được file ảnh.')
    }

    const prompt = scene.visualDescription.trim() || 'Ảnh upload thủ công cho cảnh.'
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.generatedImageAsset.create({
          data: {
            id: assetId,
            userId,
            scriptId,
            sceneId,
            prompt,
            storedName: STORED_NAME,
            mimeType: 'image/png',
            width: DEFAULT_IMAGE_WIDTH,
            height: DEFAULT_IMAGE_HEIGHT,
            provider: 'upload',
            variant,
          },
        })
        await tx.scriptScene.update({
          where: { id: sceneId },
          data: { generatedImageAssetId: created.id },
        })
        return created
      })
      return row
    } catch (error) {
      await this.safeUnlink(filePath)
      await this.prisma.generatedImageAsset.deleteMany({ where: { id: assetId } }).catch(() => {})
      throw error
    }
  }

  async generateForScene(
    userId: string,
    scriptId: string,
    sceneId: string,
    requestedProvider?: string | null,
  ) {
    const scene = await this.prisma.scriptScene.findFirst({
      where: { id: sceneId, scriptId, script: { userId } },
      include: {
        generatedImage: true,
        script: {
          select: {
            title: true,
            introduction: true,
            scenes: {
              orderBy: { sceneOrder: 'asc' },
              select: {
                sceneOrder: true,
                visualDescription: true,
                imagePromptEn: true,
                narration: true,
                screenText: true,
              },
            },
          },
        },
      },
    })
    if (!scene) throw new NotFoundException('Không tìm thấy cảnh.')

    let provider: SceneImageProvider
    try {
      provider = resolveSceneImageProvider(requestedProvider)
    } catch (error) {
      if (error instanceof HttpException) throw error
      throw new BadRequestException(error instanceof Error ? error.message : 'Provider không hợp lệ.')
    }

    const fields = {
      visualDescription: scene.visualDescription,
      imagePromptEn: scene.imagePromptEn,
      narration: scene.narration,
      screenText: scene.screenText,
      sceneOrder: scene.sceneOrder,
    }
    const fieldCheck = assertSceneHasImageFields(fields)
    if (!fieldCheck.ok) throw new BadRequestException(fieldCheck.message)

    await this.assertImageQuota(userId, scriptId, sceneId)

    const promptContext = {
      scriptTitle: scene.script.title,
      sceneOrder: scene.sceneOrder,
      introduction: scene.script.introduction,
      allScenes: scene.script.scenes.map((s) => ({
        visualDescription: s.visualDescription,
        imagePromptEn: s.imagePromptEn,
        narration: s.narration,
        screenText: s.screenText,
        sceneOrder: s.sceneOrder,
      })),
    }
    let prompt: string
    try {
      if (provider === 'gemini') {
        prompt = buildSceneImagePromptForGemini(fields, promptContext)
      } else if (provider === 'cloudflare') {
        prompt = buildSceneImagePrompt(fields, 'cloudflare', promptContext)
      } else {
        prompt = buildSceneImagePrompt(fields, 'fake')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Prompt không hợp lệ.'
      throw new BadRequestException(message)
    }

    const variant = await this.nextVariantForScene(sceneId)
    const storedProvider = storedProviderLabel(provider, provider === 'gemini' ? geminiImageModel() : undefined)

    const assetId = randomUUID()
    await ensureDir(generatedImageDir(userId, assetId))
    const filePath = generatedImageFile(userId, assetId, STORED_NAME)

    const adapter = createImageAdapter(provider)
    let output
    try {
      output = await adapter.generate({ prompt, variant })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không tạo được ảnh.'
      this.logger.warn(`generate scene image failed (${provider}): ${message}`)
      if (provider === 'gemini') {
        throw mapGeminiImageErrorToHttpException(error)
      }
      if (
        message.includes('Thiếu CLOUDFLARE') ||
        message.includes('Cloudflare hết quota') ||
        message.includes('từ chối xác thực') ||
        message.includes('mô phỏng') ||
        message.includes('provider không khả dụng')
      ) {
        throw new ServiceUnavailableException(message)
      }
      throw new InternalServerErrorException(message)
    }

    let png = output.buffer
    try {
      if (output.width !== DEFAULT_IMAGE_WIDTH || output.height !== DEFAULT_IMAGE_HEIGHT) {
        png = await rasterToPortraitPng(png, '.png', DEFAULT_IMAGE_WIDTH, DEFAULT_IMAGE_HEIGHT)
      }
      const overlayCopy = buildSceneTextOverlayCopy(fields)
      png = await applySceneTextOverlayToPng(png, { sceneOrder: scene.sceneOrder, copy: overlayCopy })
    } catch (error) {
      await this.safeUnlink(filePath)
      const message = error instanceof Error ? error.message : 'Không chèn được chữ lên ảnh.'
      throw new InternalServerErrorException(message)
    }

    try {
      await fs.writeFile(filePath, png)
    } catch (error) {
      await this.safeUnlink(filePath)
      throw new InternalServerErrorException('Không ghi được file ảnh.')
    }

    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.generatedImageAsset.create({
          data: {
            id: assetId,
            userId,
            scriptId,
            sceneId,
            prompt,
            storedName: STORED_NAME,
            mimeType: output.mimeType,
            width: output.width,
            height: output.height,
            provider: storedProvider,
            variant,
          },
        })
        await tx.scriptScene.update({
          where: { id: sceneId },
          data: { generatedImageAssetId: created.id },
        })
        return created
      })

      return row
    } catch (error) {
      await this.safeUnlink(filePath)
      await this.prisma.generatedImageAsset.deleteMany({ where: { id: assetId } }).catch(() => {})
      throw error
    }
  }

  private async nextVariantForScene(sceneId: string) {
    const agg = await this.prisma.generatedImageAsset.aggregate({
      where: { sceneId },
      _max: { variant: true },
    })
    return (agg._max.variant ?? -1) + 1
  }

  private async safeUnlink(filePath: string) {
    try {
      await fs.unlink(filePath)
    } catch {
      // ignore
    }
  }

  private async assertImageQuota(userId: string, scriptId: string, sceneId: string) {
    const count = await this.prisma.generatedImageAsset.count({ where: { sceneId } })
    if (count >= IMAGE_MAX_GENERATIONS_PER_SCENE) {
      throw new HttpException(
        `Đã đạt tối đa ${IMAGE_MAX_GENERATIONS_PER_SCENE} ảnh cho cảnh này. Hãy xóa ảnh dư trước khi tạo thêm.`,
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    const dayStart = startOfUtcDay()
    const today = await this.prisma.generatedImageAsset.count({
      where: { userId, scriptId, createdAt: { gte: dayStart } },
    })
    if (today >= IMAGE_MAX_PER_SCRIPT_PER_DAY) {
      throw new HttpException(
        `Đã đạt tối đa ${IMAGE_MAX_PER_SCRIPT_PER_DAY} ảnh/kịch bản/ngày. Thử lại sau (UTC).`,
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }
  }
}

function startOfUtcDay() {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}