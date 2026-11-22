import { Module } from '@nestjs/common'
import { FootageModule } from '../footage/footage.module'
import { TtsModule } from '../tts/tts.module'
import { VideoJobsController } from './video-jobs.controller'
import { VideoJobsService } from './video-jobs.service'
import { VideoJobsWorker } from './video-jobs.worker'

@Module({
  imports: [FootageModule, TtsModule],
  controllers: [VideoJobsController],
  providers: [VideoJobsService, VideoJobsWorker],
  exports: [VideoJobsService],
})
export class VideoJobsModule {}
