import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { randomUUID } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'

export const MAX_SCENE_IMAGE_BYTES = 12 * 1024 * 1024
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type UploadedSceneImage = {
  originalname: string
  path: string
  size: number
  mimetype?: string
}

export function sceneImageFileInterceptor(field = 'image') {
  return FileInterceptor(field, {
    storage: diskStorage({
      destination: os.tmpdir(),
      filename: (_req, file, callback) => {
        const ext = path.extname(file.originalname || '.png') || '.png'
        callback(null, `${randomUUID()}${ext}`)
      },
    }),
    limits: { fileSize: MAX_SCENE_IMAGE_BYTES },
    fileFilter: (_req, file, callback) => {
      const mime = (file.mimetype || '').toLowerCase()
      if (!ALLOWED.has(mime)) {
        callback(new Error('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.'), false)
        return
      }
      callback(null, true)
    },
  })
}