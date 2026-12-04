import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { assertAudibleWav, convertAudioToWav, probeAudioDurationMs } from './tts-media'
import { ttsRetryAfterMs } from './tts-retry'
import { DEFAULT_TTS_VOICE, ticksToMs, ttsTimeoutMs, type TtsAdapter, type TtsInput, type TtsResult, type TtsWord } from './tts.types'

export const WORD_BOUNDARY_SLACK_MS = 250

export type EdgeWordBoundaryInput = {
  type?: string
  offset?: number
  duration?: number
  text?: string
}

export type EdgeGenerateResult = {
  audio: Uint8Array | Buffer
  format?: string
  wordBoundaries?: EdgeWordBoundaryInput[]
  duration?: number
}

export type EdgeTtsClient = {
  generate: (
    text: string,
    voice?: string,
    options?: { outputFormat?: string; timeout?: number },
  ) => Promise<EdgeGenerateResult>
}

export function mapEdgeWordBoundaries(raw: EdgeWordBoundaryInput[] | undefined): TtsWord[] {
  if (!raw?.length) return []
  return raw
    .filter((item) => !item.type || item.type === 'WordBoundary')
    .map((item) => ({
      text: String(item.text || '').trim(),
      offsetMs: ticksToMs(Number(item.offset ?? 0)),
      durationMs: ticksToMs(Number(item.duration ?? 0)),
    }))
    .filter((word) => word.text.length > 0 && word.durationMs > 0)
}

export class EdgeTtsAdapter implements TtsAdapter {
  constructor(private readonly client?: EdgeTtsClient) {}

  async synthesize(input: TtsInput): Promise<TtsResult> {
    if (!this.client && process.env.VITEST && process.env.TTS_ALLOW_EDGE !== '1') {
      throw new Error('Không gọi Edge TTS trong automated tests.')
    }
    const client = this.client ?? (await loadEdgeClient())
    const voice = input.voiceName?.trim() || DEFAULT_TTS_VOICE
    let result: EdgeGenerateResult
    try {
      result = await client.generate(input.text, voice, {
        outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
        timeout: ttsTimeoutMs(),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const wrapped = new Error(`Edge TTS thất bại: ${message}`) as Error & { retryAfterMs?: number }
      const retryAfterMs = ttsRetryAfterMs(error)
      if (retryAfterMs) wrapped.retryAfterMs = retryAfterMs
      throw wrapped
    }
    const audio = result.audio
    if (!audio || audio.byteLength < 32) {
      throw new Error('Edge TTS không trả audio. Không gọi Azure hoặc Fake.')
    }
    const words = mapEdgeWordBoundaries(result.wordBoundaries)
    if (!words.length) {
      throw new Error('Edge TTS không trả WordBoundary. Không giả lập timestamps.')
    }

    await fs.mkdir(path.dirname(input.outputPath), { recursive: true })
    const tempAudio = path.join(os.tmpdir(), `fcs-edge-${randomUUID()}.${safeExt(result.format)}`)
    try {
      await fs.writeFile(tempAudio, Buffer.from(audio))
      await convertAudioToWav(tempAudio, input.outputPath)
    } finally {
      await fs.unlink(tempAudio).catch(() => undefined)
    }

    const durationMs = await probeAudioDurationMs(input.outputPath)
    await assertAudibleWav(input.outputPath)
    const lastEnd = words.reduce((max, word) => Math.max(max, word.offsetMs + word.durationMs), 0)
    if (lastEnd > durationMs + WORD_BOUNDARY_SLACK_MS) {
      throw new Error(`WordBoundary vượt thời lượng audio (${lastEnd}ms > ${durationMs}ms). Không kéo dài metadata.`)
    }
    return { audioPath: input.outputPath, durationMs, words }
  }
}

async function loadEdgeClient(): Promise<EdgeTtsClient> {
  const mod = await import('@andresaya/edge-tts')
  const tts = new mod.EdgeTTS()
  return {
    generate: (text, voice, options) => tts.generate(text, voice, options),
  }
}

function safeExt(format: string | undefined) {
  const value = (format || 'mp3').replace(/^\./, '').toLowerCase()
  if (value === 'mp3' || value === 'webm' || value === 'wav' || value === 'ogg') return value
  return 'mp3'
}
