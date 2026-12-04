import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AnalyticsModule } from './modules/analytics/analytics.module'
import { AuthModule } from './modules/auth/auth.module'
import { CalendarModule } from './modules/calendar/calendar.module'
import { DashboardModule } from './modules/dashboard/dashboard.module'
import { IdeasModule } from './modules/ideas/ideas.module'
import { ProductsModule } from './modules/products/products.module'
import { ScriptsModule } from './modules/scripts/scripts.module'
import { UsersModule } from './modules/users/users.module'
import { FootageModule } from './modules/footage/footage.module'
import { ImageGenerationModule } from './modules/image-generation/image-generation.module'
import { VideoJobsModule } from './modules/video-jobs/video-jobs.module'
import { WorkspaceModule } from './modules/workspace/workspace.module'
import { HealthModule } from './modules/health/health.module'
import { PublishingModule } from './modules/publishing/publishing.module'
import { LlmModule } from './modules/llm/llm.module'
import { PrismaModule } from './database/prisma.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    PrismaModule,
    AuthModule,
    UsersModule,
    DashboardModule,
    IdeasModule,
    ScriptsModule,
    CalendarModule,
    ProductsModule,
    AnalyticsModule,
    PublishingModule,
    FootageModule,
    ImageGenerationModule,
    VideoJobsModule,
    WorkspaceModule,
    LlmModule,
    HealthModule,
  ],
})
export class AppModule {}
