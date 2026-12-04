import { Module } from '@nestjs/common'
import { ImageQaService } from './image-qa.service'

@Module({
  providers: [ImageQaService],
  exports: [ImageQaService],
})
export class ImageQaModule {}