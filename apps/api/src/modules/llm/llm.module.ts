import { Module } from '@nestjs/common'
import { ConfigLlmAdapter } from './llm.factory'
import { LLM_ADAPTER } from './llm.types'

@Module({
  providers: [
    {
      provide: LLM_ADAPTER,
      useClass: ConfigLlmAdapter,
    },
  ],
  exports: [LLM_ADAPTER],
})
export class LlmModule {}
