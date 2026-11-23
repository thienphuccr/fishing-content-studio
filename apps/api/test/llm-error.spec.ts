import { HttpStatus, type HttpException } from '@nestjs/common'
import { ApiError } from '@google/genai'
import { describe, expect, it } from 'vitest'
import { GeminiJsonParseError } from '../src/modules/llm/llm-gemini-json'
import {
  buildLlmFailureLog,
  mapLlmErrorToHttpException,
  readLlmFailurePhase,
  readLlmProviderStatus,
  scrubForLog,
} from '../src/modules/llm/llm-error'
import { DraftPipelineError } from '../src/modules/llm/llm-draft-pipeline'

function readExceptionMessage(exception: HttpException) {
  const payload = exception.getResponse()
  if (typeof payload === 'string') return payload
  if (payload && typeof payload === 'object' && 'message' in payload) {
    const message = (payload as { message?: unknown }).message
    if (typeof message === 'string') return message
  }
  return String(payload)
}

describe('llm-error', () => {
  it('maps provider status codes to HTTP exceptions', () => {
    expect(mapLlmErrorToHttpException(new ApiError({ status: 503, message: 'high demand' })).getStatus()).toBe(
      HttpStatus.SERVICE_UNAVAILABLE,
    )
    expect(mapLlmErrorToHttpException(new ApiError({ status: 502, message: 'bad gateway' })).getStatus()).toBe(
      HttpStatus.SERVICE_UNAVAILABLE,
    )
    expect(mapLlmErrorToHttpException(new ApiError({ status: 429, message: 'rate' })).getStatus()).toBe(
      HttpStatus.TOO_MANY_REQUESTS,
    )
    expect(mapLlmErrorToHttpException(new ApiError({ status: 401, message: 'unauthorized' })).getStatus()).toBe(
      HttpStatus.BAD_GATEWAY,
    )
    expect(mapLlmErrorToHttpException(new ApiError({ status: 403, message: 'forbidden' })).getStatus()).toBe(
      HttpStatus.BAD_GATEWAY,
    )
  })

  it('maps timeout and missing key without leaking secrets in the HTTP message', () => {
    const timeout = mapLlmErrorToHttpException(new Error('Gemini quá thời gian.'))
    expect(timeout.getStatus()).toBe(HttpStatus.GATEWAY_TIMEOUT)
    expect(readExceptionMessage(timeout)).toMatch(/quá thời gian/i)

    const missingKey = mapLlmErrorToHttpException(new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.'))
    expect(missingKey.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR)
    expect(readExceptionMessage(missingKey)).not.toMatch(/GEMINI_API_KEY/)
  })

  it('maps unknown errors to HTTP 500 with a safe message', () => {
    const unknownDraft = mapLlmErrorToHttpException(new Error('internal stack detail XYZ'), 'draft')
    expect(unknownDraft.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR)
    expect(readExceptionMessage(unknownDraft)).toMatch(/bản nháp/)
    expect(readExceptionMessage(unknownDraft)).not.toMatch(/XYZ/)

    const unknownSuggest = mapLlmErrorToHttpException(new Error('internal stack detail XYZ'), 'suggest')
    expect(readExceptionMessage(unknownSuggest)).toMatch(/gợi ý được chủ đề/i)
  })

  it('uses operation-specific timeout and log event for suggest', () => {
    const timeoutSuggest = mapLlmErrorToHttpException(new Error('Gemini quá thời gian.'), 'suggest')
    expect(readExceptionMessage(timeoutSuggest)).toMatch(/gợi ý chủ đề quá thời gian/i)

    const logSuggest = buildLlmFailureLog(new ApiError({ status: 503, message: 'high demand' }), 900, 'suggest')
    expect(logSuggest.event).toBe('llm.suggest.failed')
  })

  it('scrubs secrets in log messages and builds structured failure log', () => {
    const scrubbed = scrubForLog('failed key=AIzaSyABCDEFGHIJKLMNOP and Bearer eyJ.test')
    expect(scrubbed).not.toContain('AIzaSyABCDEFGHIJKLMNOP')
    expect(scrubbed).not.toContain('eyJ.test')

    const log = buildLlmFailureLog(new ApiError({ status: 503, message: 'high demand' }), 1200)
    expect(log).toMatchObject({
      event: 'llm.generate_draft.failed',
      providerStatus: 503,
      durationMs: 1200,
      failurePhase: 'gemini_request',
    })
    expect(log.message).toContain('high demand')
  })

  it('maps DraftPipelineError to draft_validation failurePhase', () => {
    const err = new DraftPipelineError('Cảnh 1 sceneVisual.avoid: thiếu', 'structural_parse', 'scene_visual_invalid', 'INVALID')
    expect(readLlmFailurePhase(err)).toBe('draft_validation')
  })

  it('classifies JSON parse vs API errors in failurePhase', () => {
    expect(readLlmFailurePhase(new GeminiJsonParseError('Unexpected token'))).toBe('gemini_json_parse')
    const log = buildLlmFailureLog(new GeminiJsonParseError('Expected property name'), 50)
    expect(log.failurePhase).toBe('gemini_json_parse')
  })

  it('reads provider status from ApiError', () => {
    expect(readLlmProviderStatus(new ApiError({ status: 503, message: 'x' }))).toBe(503)
    expect(readLlmProviderStatus(new Error('no status'))).toBeUndefined()
  })
})