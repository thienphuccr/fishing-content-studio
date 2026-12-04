import { Module } from '@nestjs/common'
import { FootageModule } from '../footage/footage.module'
import { ImageGenerationModule } from '../image-generation/image-generation.module'
import { LlmModule } from '../llm/llm.module'
import { VideoJobsModule } from '../video-jobs/video-jobs.module'
import { ScriptsController } from './scripts.controller'
import { ScriptsService } from './scripts.service'
import { ScriptTikTokCoverService } from './script-tiktok-cover.service'
import { DraftRecoveriesController } from './draft-recoveries.controller'
import { DraftRecoveryService } from './draft-recovery.service'
import { ImageQaModule } from '../image-qa/image-qa.module'
import { PublishingModule } from '../publishing/publishing.module'

@Module({
  imports: [LlmModule, FootageModule, ImageGenerationModule, VideoJobsModule, ImageQaModule, PublishingModule],
  controllers: [ScriptsController, DraftRecoveriesController],
  providers: [ScriptsService, ScriptTikTokCoverService, DraftRecoveryService],
  exports: [ScriptsService, DraftRecoveryService],
})
export class ScriptsModule {}
