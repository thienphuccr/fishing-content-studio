import { Controller, Get, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { imageGenerationConfigForClient } from './scene-image-providers'

@Controller('config/image-generation')
@UseGuards(JwtAuthGuard)
export class ImageGenerationConfigController {
  @Get()
  getConfig() {
    return imageGenerationConfigForClient()
  }
}