import { Module } from '@nestjs/common'
import { LlmConfigController } from './llm-config.controller'
import { ConfigLlmAdapter } from './llm.factory'
import { LLM_ADAPTER } from './llm.types'

@Module({
  controllers: [LlmConfigController],
  providers: [
    {
      provide: LLM_ADAPTER,
      useClass: ConfigLlmAdapter,
    },
  ],
  exports: [LLM_ADAPTER],
})
export class LlmModule {}
