import { Controller, Get, Param, ParseUUIDPipe, Res, UseGuards } from '@nestjs/common'
import type { Response } from 'express'
import { createReadStream } from 'node:fs'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { GeneratedImageService } from './generated-image.service'

@Controller('generated-images')
@UseGuards(JwtAuthGuard)
export class GeneratedImageController {
  constructor(private readonly images: GeneratedImageService) {}

  @Get(':id/file')
  async file(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { filePath, mimeType } = await this.images.filePath(user.userId, id)
    res.setHeader('Content-Type', mimeType)
    res.setHeader('Cache-Control', 'private, max-age=3600')
    createReadStream(filePath).pipe(res)
  }
}