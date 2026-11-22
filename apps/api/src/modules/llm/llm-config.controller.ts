import { Controller, Get, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { geminiModel, llmProvider, llmTimeoutMs } from './llm.types'

@Controller('llm')
@UseGuards(JwtAuthGuard)
export class LlmConfigController {
  @Get('config')
  getConfig() {
    const provider = llmProvider()
    const isFake = provider === 'fake'
    return {
      provider: isFake ? 'fake' : 'gemini',
      providerLabel: isFake ? 'Fake' : 'Gemini',
      model: isFake ? null : geminiModel(),
      timeoutMs: llmTimeoutMs(),
    }
  }
}