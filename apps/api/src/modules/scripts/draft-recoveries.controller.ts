import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { ApplyDraftRecoveryDto } from './dto/apply-draft-recovery.dto'
import { UpdateDraftRecoveryDto } from './dto/update-draft-recovery.dto'
import { DraftRecoveryService } from './draft-recovery.service'

@Controller('draft-recoveries')
@UseGuards(JwtAuthGuard)
export class DraftRecoveriesController {
  constructor(private readonly recoveries: DraftRecoveryService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload) {
    return this.recoveries.listPending(user.userId)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.recoveries.getOwned(user.userId, id)
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDraftRecoveryDto,
  ) {
    return this.recoveries.updateContent(user.userId, id, dto)
  }

  @Post(':id/validate')
  @HttpCode(200)
  validate(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.recoveries.validate(user.userId, id)
  }

  @Post(':id/apply')
  @HttpCode(201)
  apply(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyDraftRecoveryDto,
  ) {
    return this.recoveries.apply(user.userId, id, dto)
  }

  @Post(':id/discard')
  @HttpCode(200)
  discard(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.recoveries.discard(user.userId, id)
  }
}