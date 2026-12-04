import { BadRequestException } from '@nestjs/common'
import { afterEach, describe, expect, it } from 'vitest'
import {
  assertGeminiVisionModelConfigured,
  geminiVisionQaModel,
  mapGeminiVisionError,
} from '../src/modules/image-qa/gemini-vision-config'

describe('gemini vision config', () => {
  const env = { ...process.env }

  afterEach(() => {
    process.env = { ...env }
  })

  it('rejects image generation model ids', () => {
    process.env.GEMINI_VISION_MODEL = 'gemini-3.1-flash-image'
    expect(() => assertGeminiVisionModelConfigured()).toThrow(BadRequestException)
  })

  it('uses GEMINI_VISION_MODEL when set', () => {
    process.env.GEMINI_VISION_MODEL = 'gemini-3.5-flash-lite'
    expect(geminiVisionQaModel()).toBe('gemini-3.5-flash-lite')
    expect(assertGeminiVisionModelConfigured()).toBe('gemini-3.5-flash-lite')
  })

  it('maps provider errors', () => {
    expect(mapGeminiVisionError(new Error('404 model not found'))).toMatch(/không tồn tại/)
    expect(mapGeminiVisionError(new Error('429 quota'))).toMatch(/quota/)
  })
})