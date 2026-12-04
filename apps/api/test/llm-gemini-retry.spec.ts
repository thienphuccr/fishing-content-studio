import { ApiError } from '@google/genai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isRetryableGeminiError, withGeminiTransientRetry } from '../src/modules/llm/llm-gemini-retry'

describe('llm-gemini-retry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    process.env.LLM_TIMEOUT_MS = '5000'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('không retry 401/403/400', async () => {
    expect(isRetryableGeminiError(new ApiError({ status: 401, message: 'nope' }))).toBe(false)
    expect(isRetryableGeminiError(new ApiError({ status: 403, message: 'nope' }))).toBe(false)
    expect(isRetryableGeminiError(new ApiError({ status: 400, message: 'nope' }))).toBe(false)
  })

  it('retry 503 tối đa 2 lần rồi throw', async () => {
    const err503 = () => new ApiError({ status: 503, message: 'busy' })
    const fn = vi
      .fn()
      .mockRejectedValueOnce(err503())
      .mockRejectedValueOnce(err503())
      .mockRejectedValueOnce(err503())

    const promise = withGeminiTransientRetry('test', fn, { maxRetries: 2, deadlineMs: 60_000 })
    const expectation = expect(promise).rejects.toMatchObject({ status: 503 })
    await vi.runAllTimersAsync()
    await expectation
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('503 rồi thành công ở lần retry', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new ApiError({ status: 503, message: 'busy' }))
      .mockResolvedValueOnce('ok')

    const promise = withGeminiTransientRetry('test', fn, { maxRetries: 2, deadlineMs: 60_000 })
    await vi.runAllTimersAsync()
    await expect(promise).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('429 được coi là retryable', async () => {
    expect(isRetryableGeminiError(new ApiError({ status: 429, message: 'rate' }))).toBe(true)
  })
})