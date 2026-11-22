import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import type { Response } from 'express'
import { createReadStream } from 'node:fs'
import { sceneImageFileInterceptor, type UploadedSceneImage } from '../image-generation/scene-image-upload'
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { GenerateSceneImageDto } from '../image-generation/dto/generate-scene-image.dto'
import { CreateScriptDto, CreateScriptSceneDto } from './dto/create-script.dto'
import { GenerateDraftDto } from './dto/generate-draft.dto'
import { QueryScriptDto } from './dto/query-script.dto'
import { ReorderScenesDto } from './dto/reorder-scenes.dto'
import { UpdateSceneDto } from './dto/update-scene.dto'
import { UpdateScriptDto } from './dto/update-script.dto'
import { MarkScriptPublishedDto } from './dto/mark-script-published.dto'
import { VideoJobsService } from '../video-jobs/video-jobs.service'
import { RenderScriptVideoDto } from './dto/render-script-video.dto'
import { ScriptsService } from './scripts.service'
import { DeleteTikTokCoverDto } from './dto/delete-tiktok-cover.dto'
import { ScriptTikTokCoverService } from './script-tiktok-cover.service'
import { tiktokCoverFileInterceptor, type UploadedTikTokCover } from './script-tiktok-cover-upload'

@Controller('scripts')
@UseGuards(JwtAuthGuard)
export class ScriptsController {
  constructor(
    private readonly scripts: ScriptsService,
    private readonly videoJobs: VideoJobsService,
    private readonly tiktokCovers: ScriptTikTokCoverService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryScriptDto) {
    return this.scripts.list(user.userId, query)
  }

  @Post('generate-draft')
  @HttpCode(201)
  generateDraft(@CurrentUser() user: AuthPayload, @Body() dto: GenerateDraftDto) {
    return this.scripts.generateDraft(user.userId, dto)
  }

  @Post(':id/render-video')
  @HttpCode(202)
  renderVideo(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenderScriptVideoDto,
  ) {
    const showSubtitles = dto.showSubtitles === true
    return this.videoJobs.createFromScript(user.userId, id, {
      showSubtitles,
      transitionPreset: dto.transitionPreset,
    })
  }

  @Get(':scriptId/generated-images')
  listGeneratedImages(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
  ) {
    return this.scripts.listGeneratedImages(user.userId, scriptId)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.scripts.get(user.userId, id)
  }

  @Post()
  create(@CurrentUser() user: AuthPayload, @Body() dto: CreateScriptDto) {
    return this.scripts.create(user.userId, dto)
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateScriptDto,
  ) {
    return this.scripts.update(user.userId, id, dto)
  }

  @Post(':id/mark-published')
  @HttpCode(200)
  markPublished(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkScriptPublishedDto,
  ) {
    return this.scripts.markPublished(user.userId, id, dto)
  }

  @Get(':id/tiktok-cover')
  getTikTokCover(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.tiktokCovers.getMeta(user.userId, id)
  }

  @Get(':id/tiktok-cover/file')
  async tikTokCoverFile(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { filePath, mimeType } = await this.tiktokCovers.filePath(user.userId, id)
    res.setHeader('Content-Type', mimeType)
    res.setHeader('Cache-Control', 'private, max-age=300')
    createReadStream(filePath).pipe(res)
  }

  @Post(':id/tiktok-cover')
  @HttpCode(201)
  @UseInterceptors(tiktokCoverFileInterceptor())
  uploadTikTokCover(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedTikTokCover | undefined,
  ) {
    if (!file) throw new BadRequestException('Cần file ảnh (field image).')
    return this.tiktokCovers.upload(user.userId, id, file)
  }

  @Delete(':id/tiktok-cover')
  removeTikTokCover(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeleteTikTokCoverDto,
  ) {
    return this.tiktokCovers.remove(user.userId, id, dto)
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.scripts.remove(user.userId, id)
  }

  @Get(':scriptId/scenes')
  listScenes(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.scripts.listScenes(user.userId, scriptId, query)
  }

  @Post(':scriptId/scenes/reorder')
  reorderScenes(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Body() dto: ReorderScenesDto,
  ) {
    return this.scripts.reorderScenes(user.userId, scriptId, dto)
  }

  @Post(':scriptId/scenes')
  addScene(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Body() dto: CreateScriptSceneDto,
  ) {
    return this.scripts.addScene(user.userId, scriptId, dto)
  }

  @Get(':scriptId/scenes/:sceneId/generated-images')
  listSceneGeneratedImages(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
  ) {
    return this.scripts.listSceneGeneratedImages(user.userId, scriptId, sceneId)
  }

  @Delete(':scriptId/scenes/:sceneId/generated-images/:imageId')
  removeSceneGeneratedImage(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.scripts.deleteSceneGeneratedImage(user.userId, scriptId, sceneId, imageId)
  }

  @Get(':scriptId/scenes/:sceneId')
  getScene(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
  ) {
    return this.scripts.getScene(user.userId, scriptId, sceneId)
  }

  @Post(':scriptId/scenes/:sceneId/generate-image')
  @HttpCode(201)
  generateSceneImage(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Body() dto: GenerateSceneImageDto,
  ) {
    return this.scripts.generateSceneImage(user.userId, scriptId, sceneId, dto?.provider)
  }

  @Post(':scriptId/scenes/:sceneId/upload-image')
  @HttpCode(201)
  @UseInterceptors(sceneImageFileInterceptor())
  uploadSceneImage(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @UploadedFile() file: UploadedSceneImage | undefined,
  ) {
    if (!file) throw new BadRequestException('Cần file ảnh (field image).')
    return this.scripts.uploadSceneImage(user.userId, scriptId, sceneId, file)
  }

  @Patch(':scriptId/scenes/:sceneId')
  updateScene(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Body() dto: UpdateSceneDto,
  ) {
    return this.scripts.updateScene(user.userId, scriptId, sceneId, dto)
  }

  @Delete(':scriptId/scenes/:sceneId')
  removeScene(
    @CurrentUser() user: AuthPayload,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
  ) {
    return this.scripts.removeScene(user.userId, scriptId, sceneId)
  }
}
