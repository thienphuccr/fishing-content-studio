import { Module } from '@nestjs/common'
import { LlmModule } from '../llm/llm.module'
import { IdeasController } from './ideas.controller'
import { IdeasService } from './ideas.service'

@Module({
  imports: [LlmModule],
  controllers: [IdeasController],
  providers: [IdeasService],
})
export class IdeasModule {}
