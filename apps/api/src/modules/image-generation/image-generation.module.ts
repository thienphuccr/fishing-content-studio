import { Module } from '@nestjs/common'
import { ConfigImageAdapter } from './image.factory'
import { GeneratedImageController } from './generated-image.controller'
import { GeneratedImageService } from './generated-image.service'
import { IMAGE_ADAPTER } from './image.types'

@Module({
  controllers: [GeneratedImageController],
  providers: [
    GeneratedImageService,
    {
      provide: IMAGE_ADAPTER,
      useClass: ConfigImageAdapter,
    },
  ],
  exports: [GeneratedImageService, IMAGE_ADAPTER],
})
export class ImageGenerationModule {}