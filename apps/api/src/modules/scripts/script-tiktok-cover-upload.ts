import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { randomUUID } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'

export const MAX_TIKTOK_COVER_BYTES = 8 * 1024 * 1024
const ALLOWED = new Set(['image/jpeg', 'image/png'])

export type UploadedTikTokCover = {
  originalname: string
  path: string
  size: number
  mimetype?: string
}

export function tiktokCoverFileInterceptor(field = 'image') {
  return FileInterceptor(field, {
    storage: diskStorage({
      destination: os.tmpdir(),
      filename: (_req, file, callback) => {
        const ext = path.extname(file.originalname || '.png') || '.png'
        callback(null, `${randomUUID()}${ext}`)
      },
    }),
    limits: { fileSize: MAX_TIKTOK_COVER_BYTES },
    fileFilter: (_req, file, callback) => {
      const mime = (file.mimetype || '').toLowerCase()
      if (!ALLOWED.has(mime)) {
        callback(new Error('Chỉ hỗ trợ ảnh PNG hoặc JPEG.'), false)
        return
      }
      callback(null, true)
    },
  })
}