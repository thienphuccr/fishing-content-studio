import { Module } from '@nestjs/common'
import { PublishingModule } from '../publishing/publishing.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'

@Module({
  imports: [PublishingModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
