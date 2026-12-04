import { AzureSpeechTtsAdapter } from './azure-speech.adapter'
import { EdgeTtsAdapter } from './edge-tts.adapter'
import { FakeTtsAdapter } from './fake-tts.adapter'
import { isEdgeTtsProvider } from './tts-pacing'
import { withTtsConcurrency } from './tts-concurrency'
import type { TtsAdapter, TtsInput } from './tts.types'

export function createTtsAdapter(providerRaw = process.env.TTS_PROVIDER): TtsAdapter {
  const provider = (providerRaw || 'azure').trim().toLowerCase()
  if (provider === 'fake') return new FakeTtsAdapter()
  if (provider === 'edge') return new EdgeTtsAdapter()
  return new AzureSpeechTtsAdapter()
}

export class ConfigTtsAdapter implements TtsAdapter {
  synthesize(input: TtsInput) {
    const adapter = createTtsAdapter()
    if (!isEdgeTtsProvider()) return adapter.synthesize(input)
    return withTtsConcurrency(() => adapter.synthesize(input))
  }
}
