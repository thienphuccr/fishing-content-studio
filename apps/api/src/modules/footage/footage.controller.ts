import {
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import type { Response } from 'express'
import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import { assertInsideStorage, footageFile } from '../video-jobs/storage-paths'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { clipFileInterceptor, type UploadedClip } from './clip-upload'
import { QueryFootageDto } from './dto/query-footage.dto'
import { FootageService } from './footage.service'

@Controller('footage')
@UseGuards(JwtAuthGuard)
export class FootageController {
  constructor(private readonly footage: FootageService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryFootageDto) {
    return this.footage.list(user.userId, query)
  }

  @Post()
  @HttpCode(201)
  @UseInterceptors(clipFileInterceptor())
  create(@CurrentUser() user: AuthPayload, @UploadedFile() file: UploadedClip | undefined) {
    return this.footage.createFromUpload(user.userId, file)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    const row = this.footage.get(user.userId, id)
    return row.then((footage) => ({ ...footage, previewUrl: `/footage/${footage.id}/file` }))
  }

  @Get(':id/file')
  async streamFile(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const footage = await this.footage.getOwned(user.userId, id)
    const filePath = footageFile(user.userId, footage.id, footage.storedName)
    assertInsideStorage(filePath)
    try {
      await fs.access(filePath)
    } catch {
      throw new NotFoundException('File clip không còn trên đĩa.')
    }
    const mime =
      footage.format === 'mov'
        ? 'video/quicktime'
        : footage.format === 'webm'
          ? 'video/webm'
          : 'video/mp4'
    res.set({ 'Content-Type': mime, 'Cache-Control': 'private, max-age=3600' })
    return new StreamableFile(createReadStream(filePath))
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.footage.remove(user.userId, id)
  }
}
