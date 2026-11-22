import { describe, expect, it } from 'vitest'
import { AzureSpeechTtsAdapter } from '../src/modules/tts/azure-speech.adapter'
import { EdgeTtsAdapter } from '../src/modules/tts/edge-tts.adapter'
import { createTtsAdapter } from '../src/modules/tts/tts.factory'
import { FakeTtsAdapter } from '../src/modules/tts/fake-tts.adapter'
import { isAuthTtsError, isEdgeQuotaTtsError, isRetryableTtsError, withTtsRetry } from '../src/modules/tts/tts-retry'
import { ticksToMs } from '../src/modules/tts/tts.types'

describe('TTS adapters and retry', () => {
  it('converts Azure WordBoundary ticks to milliseconds', () => {
    expect(ticksToMs(10_000)).toBe(1)
    expect(ticksToMs(150_000)).toBe(15)
    expect(ticksToMs(0)).toBe(0)
  })

  it('uses Fake only when TTS_PROVIDER=fake', () => {
    expect(createTtsAdapter('fake')).toBeInstanceOf(FakeTtsAdapter)
    expect(createTtsAdapter('edge')).toBeInstanceOf(EdgeTtsAdapter)
    expect(createTtsAdapter('azure')).toBeInstanceOf(AzureSpeechTtsAdapter)
    expect(createTtsAdapter('')).toBeInstanceOf(AzureSpeechTtsAdapter)
  })

  it('fails Azure adapter without keys and does not import the cloud SDK path as a network call', async () => {
    const previousKey = process.env.AZURE_SPEECH_KEY
    const previousRegion = process.env.AZURE_SPEECH_REGION
    delete process.env.AZURE_SPEECH_KEY
    delete process.env.AZURE_SPEECH_REGION
    try {
      await expect(
        new AzureSpeechTtsAdapter().synthesize({
          text: 'Câu mực đêm ven bờ.',
          voiceName: 'vi-VN-HoaiMyNeural',
          outputPath: 'voice.wav',
        }),
      ).rejects.toThrow(/AZURE_SPEECH/i)
    } finally {
      if (previousKey === undefined) delete process.env.AZURE_SPEECH_KEY
      else process.env.AZURE_SPEECH_KEY = previousKey
      if (previousRegion === undefined) delete process.env.AZURE_SPEECH_REGION
      else process.env.AZURE_SPEECH_REGION = previousRegion
    }
  })

  it('retries transient errors but not authentication errors', async () => {
    expect(isAuthTtsError(new Error('401 Unauthorized: invalid subscription key.'))).toBe(true)
    expect(isRetryableTtsError(new Error('401 Unauthorized: invalid subscription key.'))).toBe(false)
    expect(isRetryableTtsError(new Error('503 network temporarily unavailable'))).toBe(true)
    expect(isEdgeQuotaTtsError(new Error('429 too many requests'))).toBe(true)

    let authAttempts = 0
    await expect(
      withTtsRetry(
        async () => {
          authAttempts += 1
          throw new Error('401 Unauthorized: invalid subscription key.')
        },
        { retries: 2, timeoutMs: 1000 },
      ),
    ).rejects.toThrow(/401/)
    expect(authAttempts).toBe(1)

    let netAttempts = 0
    await expect(
      withTtsRetry(
        async () => {
          netAttempts += 1
          throw new Error('503 network temporarily unavailable')
        },
        { retries: 2, timeoutMs: 1000 },
      ),
    ).rejects.toThrow(/503/)
    expect(netAttempts).toBe(3)
  })

  it('times out a hanging TTS call', async () => {
    await expect(withTtsRetry(() => new Promise(() => undefined), { retries: 0, timeoutMs: 40 })).rejects.toThrow(
      /thời gian/i,
    )
  })
})
