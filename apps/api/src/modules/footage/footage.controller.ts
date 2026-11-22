import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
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
    return this.footage.get(user.userId, id)
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.footage.remove(user.userId, id)
  }
}
