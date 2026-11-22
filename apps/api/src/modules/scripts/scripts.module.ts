import { Module } from '@nestjs/common'
import { FootageModule } from '../footage/footage.module'
import { ImageGenerationModule } from '../image-generation/image-generation.module'
import { LlmModule } from '../llm/llm.module'
import { VideoJobsModule } from '../video-jobs/video-jobs.module'
import { ScriptsController } from './scripts.controller'
import { ScriptsService } from './scripts.service'
import { ScriptTikTokCoverService } from './script-tiktok-cover.service'

@Module({
  imports: [LlmModule, FootageModule, ImageGenerationModule, VideoJobsModule],
  controllers: [ScriptsController],
  providers: [ScriptsService, ScriptTikTokCoverService],
})
export class ScriptsModule {}
