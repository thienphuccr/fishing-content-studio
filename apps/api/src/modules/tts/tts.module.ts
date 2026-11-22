import { Module } from '@nestjs/common'
import { ConfigTtsAdapter } from './tts.factory'
import { TTS_ADAPTER } from './tts.types'

@Module({
  providers: [
    {
      provide: TTS_ADAPTER,
      useClass: ConfigTtsAdapter,
    },
  ],
  exports: [TTS_ADAPTER],
})
export class TtsModule {}
