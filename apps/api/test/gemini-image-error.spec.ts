import { describe, expect, it } from 'vitest'
import { HttpStatus } from '@nestjs/common'
import { ApiError } from '@google/genai'
import { mapGeminiImageErrorToHttpException } from '../src/modules/image-generation/gemini-image-error'

describe('gemini image errors', () => {
  it('maps 429 to too many requests message', () => {
    const err = mapGeminiImageErrorToHttpException(new ApiError({ status: 429, message: 'Rate limited' }))
    expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS)
    expect(err.message).toMatch(/Flux Schnell/i)
  })

  it('maps billing/403 clearly', () => {
    const err = mapGeminiImageErrorToHttpException(new ApiError({ status: 403, message: 'billing required' }))
    expect(err.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE)
    expect(err.message).toMatch(/thanh toán|Flux/i)
  })
})