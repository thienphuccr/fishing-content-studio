import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { clipFileInterceptor, type UploadedClip } from '../footage/clip-upload'
import { CreateVideoJobDto } from './dto/create-video-job.dto'
import { QueryVideoJobDto } from './dto/query-video-job.dto'
import { sendMp4WithRange } from './range'
import { VideoJobsService } from './video-jobs.service'

@Controller('video-jobs')
@UseGuards(JwtAuthGuard)
export class VideoJobsController {
  constructor(private readonly videoJobs: VideoJobsService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryVideoJobDto) {
    return this.videoJobs.list(user.userId, query)
  }

  @Post()
  @HttpCode(202)
  @UseInterceptors(clipFileInterceptor())
  create(
    @CurrentUser() user: AuthPayload,
    @UploadedFile() file: UploadedClip | undefined,
    @Body() dto: CreateVideoJobDto,
  ) {
    return this.videoJobs.create(
      user.userId,
      file,
      dto.overlayText,
      dto.footageId,
      dto.narration,
      dto.voiceName,
    )
  }

  @Get(':id/output')
  async output(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const filePath = await this.videoJobs.outputPath(user.userId, id)
    await sendMp4WithRange(req, res, filePath)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.videoJobs.get(user.userId, id)
  }

  @Delete(':id')
  @HttpCode(200)
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.videoJobs.remove(user.userId, id)
  }
}
