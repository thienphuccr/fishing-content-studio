import { createHash } from 'node:crypto'
import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import { BadRequestException } from '@nestjs/common'
import { resolveContentBrand } from '@fcs/shared'
import { assertInsideStorage, generatedImageFile, scriptCoverFile } from '../video-jobs/storage-paths'

export const IMAGE_QA_MAX_BYTES = 8 * 1024 * 1024
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp'])

export function sha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

export async function readBoundedImageFile(filePath: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const safe = assertInsideStorage(filePath)
  await access(safe)
  const buffer = await readFile(safe)
  if (buffer.length > IMAGE_QA_MAX_BYTES) {
    throw new BadRequestException(`Ảnh vượt ${IMAGE_QA_MAX_BYTES / (1024 * 1024)}MB.`)
  }
  const mimeType = sniffMime(buffer)
  if (!ALLOWED_MIME.has(mimeType)) {
    throw new BadRequestException('MIME không hỗ trợ (png/jpeg/webp).')
  }
  return { buffer, mimeType }
}

function sniffMime(buf: Buffer): string {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50) return 'image/png'
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg'
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp'
  }
  return 'image/png'
}

export async function loadSceneImageBytes(userId: string, assetId: string, storedName: string) {
  return readBoundedImageFile(generatedImageFile(userId, assetId, storedName))
}

export async function loadCoverImageBytes(userId: string, scriptId: string, storedName: string) {
  return readBoundedImageFile(scriptCoverFile(userId, scriptId, storedName))
}

export async function tryLoadBrandLogo(
  episodeNumber?: number,
): Promise<{ mimeType: string; base64: string } | null> {
  const fileName = path.basename(resolveContentBrand(episodeNumber).logoStudioPath)
  const candidate = path.join(process.cwd(), 'apps', 'web', 'public', fileName)
  try {
    const { buffer, mimeType } = await readBoundedImageFile(candidate)
    if (buffer.length < 32) return null
    return { mimeType, base64: buffer.toString('base64') }
  } catch {
    return null
  }
}