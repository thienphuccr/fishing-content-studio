import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { FfmpegRunner } from './ffmpeg.runner'
import { VideoJobsService } from './video-jobs.service'

@Injectable()
export class VideoJobsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VideoJobsWorker.name)
  private timer: NodeJS.Timeout | null = null
  private busy = false

  constructor(
    private readonly jobs: VideoJobsService,
    private readonly ffmpeg: FfmpegRunner,
  ) {}

  async onModuleInit() {
    if (process.env.VIDEO_WORKER === '0') {
      this.logger.log('Video worker disabled (VIDEO_WORKER=0).')
      return
    }
    await this.jobs.recoverInterrupted()
    this.timer = setInterval(() => {
      void this.tick()
    }, 750)
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.ffmpeg.killCurrent()
  }

  async tick() {
    if (this.busy) return
    this.busy = true
    try {
      await this.processNext()
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : error)
    } finally {
      this.busy = false
    }
  }

  async processNext() {
    const claimed = await this.jobs.claimNext()
    if (!claimed) return
    await this.jobs.processClaimed(claimed.id)
  }
}
