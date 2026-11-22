import { Module } from '@nestjs/common'
import { FfmpegRunner } from '../video-jobs/ffmpeg.runner'
import { FootageController } from './footage.controller'
import { FootageService } from './footage.service'

@Module({
  controllers: [FootageController],
  providers: [FfmpegRunner, FootageService],
  exports: [FootageService, FfmpegRunner],
})
export class FootageModule {}
