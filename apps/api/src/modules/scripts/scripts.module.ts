import { Module } from '@nestjs/common'
import { LlmModule } from '../llm/llm.module'
import { ScriptsController } from './scripts.controller'
import { ScriptsService } from './scripts.service'

@Module({
  imports: [LlmModule],
  controllers: [ScriptsController],
  providers: [ScriptsService],
})
export class ScriptsModule {}
