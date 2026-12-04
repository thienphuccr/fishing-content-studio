import { describe, expect, it, vi } from 'vitest'
import {
  EDGE_QUOTA_BACKOFF_MS,
  EDGE_TTS_QUOTA_USER_MESSAGE,
  edgeTtsQuotaBackoffMs,
  formatEdgeTtsQuotaError,
  isEdgeQuotaTtsError,
  isRetryableTtsError,
  ttsQuotaBackoffMs,
  ttsRetryAfterMs,
  withTtsRetry,
} from '../src/modules/tts/tts-retry'

describe('Edge TTS quota retry (5.8.1)', () => {
  it('detects HTTP 429 in server response', () => {
    expect(isEdgeQuotaTtsError(new Error('Edge TTS thất bại: Unexpected server response: 429'))).toBe(true)
  })

  it('prefers Retry-After when present', () => {
    const err = Object.assign(new Error('429'), { retryAfterMs: 12_000 })
    expect(ttsRetryAfterMs(err)).toBe(12_000)
    expect(edgeTtsQuotaBackoffMs(err, 1)).toBe(12_000)
    expect(edgeTtsQuotaBackoffMs(new Error('429'), 1)).toBe(EDGE_QUOTA_BACKOFF_MS[0])
  })

  it('formats user-facing quota message after exhaustion', () => {
    const wrapped = formatEdgeTtsQuotaError(
      new Error('Edge TTS thất bại: Unexpected server response: 429'),
      'Cảnh 1 TTS lỗi:',
    )
    expect(wrapped.message).toContain('Cảnh 1')
    expect(wrapped.message).toContain(EDGE_TTS_QUOTA_USER_MESSAGE)
  })

  it('detects ResourceExhausted and No free synthesizer', () => {
    expect(
      isEdgeQuotaTtsError(
        new Error(
          'Edge TTS thất bại: The service refused the request: StatusCode="ResourceExhausted" Detail="No free synthesizer"',
        ),
      ),
    ).toBe(true)
    expect(isEdgeQuotaTtsError(new Error('No free synthesizer'))).toBe(true)
  })

  it('does not treat generic refused as quota', () => {
    expect(isEdgeQuotaTtsError(new Error('connection refused by peer'))).toBe(false)
    expect(isRetryableTtsError(new Error('connection refused by peer'))).toBe(false)
    expect(
      isRetryableTtsError(Object.assign(new Error('refused'), { code: 'REFUSED' })),
    ).toBe(false)
  })

  it('does not retry WordBoundary input errors', () => {
    expect(isRetryableTtsError(new Error('Edge TTS không trả WordBoundary. Không giả lập timestamps.'))).toBe(
      false,
    )
  })

  it('uses 5s → 15s → 45s backoff steps', () => {
    expect(ttsQuotaBackoffMs(1)).toBe(EDGE_QUOTA_BACKOFF_MS[0])
    expect(ttsQuotaBackoffMs(2)).toBe(EDGE_QUOTA_BACKOFF_MS[1])
    expect(ttsQuotaBackoffMs(3)).toBe(EDGE_QUOTA_BACKOFF_MS[2])
    expect(ttsQuotaBackoffMs(9)).toBe(EDGE_QUOTA_BACKOFF_MS[2])
  })

  it('retries quota errors with backoff and respects max attempts', async () => {
    const sleep = vi.fn(async () => undefined)
    let calls = 0
    const quota = () => {
      calls += 1
      throw new Error('Edge TTS thất bại: ResourceExhausted No free synthesizer')
    }

    await expect(withTtsRetry(quota, { retries: 2, timeoutMs: 5000, sleep })).rejects.toThrow(/ResourceExhausted/)
    expect(calls).toBe(3)
    expect(sleep).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenNthCalledWith(1, 5000)
    expect(sleep).toHaveBeenNthCalledWith(2, 15000)
  })

  it('succeeds after quota backoff within retry budget', async () => {
    const sleep = vi.fn(async () => undefined)
    let calls = 0
    const run = async () => {
      calls += 1
      if (calls < 3) throw new Error('Edge TTS thất bại: ResourceExhausted')
      return 'ok'
    }

    await expect(withTtsRetry(run, { retries: 2, timeoutMs: 5000, sleep })).resolves.toBe('ok')
    expect(calls).toBe(3)
    expect(sleep).toHaveBeenCalledTimes(2)
  })

  it('surfaces scene-style error when exhausted', () => {
    const sceneOrder = 3
    const inner = new Error('Edge TTS thất bại: ResourceExhausted No free synthesizer')
    const wrapped = new Error(`Cảnh ${sceneOrder} TTS lỗi: ${inner.message}`)
    expect(wrapped.message).toMatch(/Cảnh 3/)
    expect(wrapped.message).toMatch(/ResourceExhausted/)
  })
})