import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { randomUUID } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'

export const MAX_CLIP_BYTES = 200 * 1024 * 1024

export type UploadedClip = {
  originalname: string
  path: string
  size: number
  mimetype?: string
}

export function clipFileInterceptor(field = 'clip') {
  return FileInterceptor(field, {
    storage: diskStorage({
      destination: os.tmpdir(),
      filename: (_req, file, callback) => {
        callback(null, `${randomUUID()}${path.extname(file.originalname || '.mp4')}`)
      },
    }),
    limits: { fileSize: MAX_CLIP_BYTES },
  })
}
