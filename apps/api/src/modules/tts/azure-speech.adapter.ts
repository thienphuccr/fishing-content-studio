import fs from 'node:fs'
import path from 'node:path'
import { ticksToMs, type TtsAdapter, type TtsInput, type TtsResult, type TtsWord } from './tts.types'

export class AzureSpeechTtsAdapter implements TtsAdapter {
  async synthesize(input: TtsInput): Promise<TtsResult> {
    const key = process.env.AZURE_SPEECH_KEY?.trim()
    const region = process.env.AZURE_SPEECH_REGION?.trim()
    if (!key || !region) {
      throw new Error('Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION. Không gọi Azure Speech.')
    }
    if (process.env.VITEST && process.env.TTS_ALLOW_AZURE !== '1') {
      throw new Error('Không gọi Azure Speech trong automated tests.')
    }
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    return synthesizeOnce(input, key, region)
  }
}

async function synthesizeOnce(input: TtsInput, key: string, region: string): Promise<TtsResult> {
  const sdk = await import('microsoft-cognitiveservices-speech-sdk')
  const speechConfig = sdk.SpeechConfig.fromSubscription(key, region)
  speechConfig.speechSynthesisVoiceName = input.voiceName
  speechConfig.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Riff16Khz16BitMonoPcm
  const audioConfig = sdk.AudioConfig.fromAudioFileOutput(input.outputPath)
  const synthesizer = new sdk.SpeechSynthesizer(speechConfig, audioConfig)
  const words: TtsWord[] = []

  synthesizer.wordBoundary = (_sender, event) => {
    const boundary = event as {
      audioOffset?: number
      offset?: number
      duration?: number
      text?: string
      boundaryType?: number | string
    }
    const boundaryType = String(boundary.boundaryType ?? '')
    if (boundaryType && /punct|sentence/i.test(boundaryType) && !/word/i.test(boundaryType)) return
    const text = String(boundary.text || '').trim()
    if (!text) return
    words.push({
      text,
      offsetMs: ticksToMs(Number(boundary.audioOffset ?? boundary.offset ?? 0)),
      durationMs: ticksToMs(Number(boundary.duration ?? 0)),
    })
  }

  try {
    const result = await new Promise<{ reason: number; errorDetails?: string; audioDuration?: number }>(
      (resolve, reject) => {
        synthesizer.speakTextAsync(
          input.text,
          (value) => resolve(value),
          (error) => reject(new Error(String(error))),
        )
      },
    )
    if (result.reason !== sdk.ResultReason.SynthesizingAudioCompleted) {
      throw new Error(result.errorDetails || `TTS Azure thất bại (${result.reason}).`)
    }
    const audioDurationMs = ticksToMs(Number(result.audioDuration || 0))
    const lastWordEnd = words.reduce((max, word) => Math.max(max, word.offsetMs + word.durationMs), 0)
    const durationMs = Math.max(audioDurationMs, lastWordEnd, 1)
    if (words.length === 0) {
      throw new Error('Azure Speech không trả WordBoundary. Không giả lập timestamps.')
    }
    return { audioPath: input.outputPath, durationMs, words }
  } finally {
    synthesizer.close()
  }
}
