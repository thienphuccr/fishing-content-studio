import { Module } from '@nestjs/common'
import { PrismaModule } from '../../database/prisma.module'
import { PublishingController } from './publishing.controller'
import { PublishingSettingsService } from './publishing-settings.service'
import { ScriptPublishingService } from './script-publishing.service'

@Module({
  imports: [PrismaModule],
  controllers: [PublishingController],
  providers: [PublishingSettingsService, ScriptPublishingService],
  exports: [PublishingSettingsService, ScriptPublishingService],
})
export class PublishingModule {}