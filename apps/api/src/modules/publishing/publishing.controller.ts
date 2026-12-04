import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PublishingSettingsService, type PublishingSettingsDto } from './publishing-settings.service'

@Controller('publishing')
@UseGuards(JwtAuthGuard)
export class PublishingController {
  constructor(private readonly settings: PublishingSettingsService) {}

  @Get('settings')
  getSettings(@CurrentUser() user: AuthPayload) {
    return this.settings.get(user.userId)
  }

  @Patch('settings')
  updateSettings(@CurrentUser() user: AuthPayload, @Body() body: Partial<PublishingSettingsDto>) {
    return this.settings.update(user.userId, body)
  }
}