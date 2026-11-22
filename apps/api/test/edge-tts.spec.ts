import { spawn } from 'node:child_process'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AzureSpeechTtsAdapter } from '../src/modules/tts/azure-speech.adapter'
import {
  EdgeTtsAdapter,
  WORD_BOUNDARY_SLACK_MS,
  mapEdgeWordBoundaries,
  type EdgeTtsClient,
} from '../src/modules/tts/edge-tts.adapter'
import { FakeTtsAdapter } from '../src/modules/tts/fake-tts.adapter'
import { createTtsAdapter } from '../src/modules/tts/tts.factory'
import { isRetryableTtsError } from '../src/modules/tts/tts-retry'
import { ticksToMs } from '../src/modules/tts/tts.types'

const VIETNAMESE = 'Câu mực đêm ven bờ.'

describe('Edge TTS adapter (no network)', () => {
  const dirs: string[] = []

  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
  })

  it('keeps Azure default and only uses Edge when TTS_PROVIDER=edge', () => {
    expect(createTtsAdapter('edge')).toBeInstanceOf(EdgeTtsAdapter)
    expect(createTtsAdapter('fake')).toBeInstanceOf(FakeTtsAdapter)
    expect(createTtsAdapter('azure')).toBeInstanceOf(AzureSpeechTtsAdapter)
    expect(createTtsAdapter('')).toBeInstanceOf(AzureSpeechTtsAdapter)
  })

  it('maps 100ns ticks to milliseconds and keeps Vietnamese Unicode', () => {
    const words = mapEdgeWordBoundaries([
      { type: 'WordBoundary', offset: 400_000, duration: 2_200_000, text: 'Câu' },
      { type: 'WordBoundary', offset: 2_800_000, duration: 3_100_000, text: 'mực' },
      { type: 'SentenceBoundary', offset: 0, duration: 15_000_000, text: VIETNAMESE },
      { type: 'WordBoundary', offset: 6_200_000, duration: 2_600_000, text: 'đêm' },
      { type: 'WordBoundary', offset: 9_200_000, duration: 1_800_000, text: 'ven' },
      { type: 'WordBoundary', offset: 11_400_000, duration: 3_600_000, text: 'bờ.' },
    ])
    expect(words.map((word) => word.text)).toEqual(['Câu', 'mực', 'đêm', 'ven', 'bờ.'])
    expect(words[0].offsetMs).toBe(ticksToMs(400_000))
    expect(words[1].durationMs).toBe(310)
    expect(new Set(words.map((word) => word.durationMs)).size).toBeGreaterThan(1)
    const even = Math.round(1500 / words.length)
    expect(words.every((word) => word.durationMs === even)).toBe(false)
  })

  it('fails without WordBoundary and does not invent timestamps', async () => {
    const dir = await tempDir()
    const adapter = new EdgeTtsAdapter({
      generate: async () => ({
        audio: Buffer.alloc(64, 1),
        format: 'mp3',
        wordBoundaries: [],
      }),
    })
    await expect(
      adapter.synthesize({ text: VIETNAMESE, voiceName: 'vi-VN-HoaiMyNeural', outputPath: path.join(dir, 'voice.wav') }),
    ).rejects.toThrow(/WordBoundary/)
  })

  it('surfaces network errors without falling back', async () => {
    const dir = await tempDir()
    const adapter = new EdgeTtsAdapter({
      generate: async () => {
        throw Object.assign(new Error('503 network temporarily unavailable'), { code: 'NETWORK' })
      },
    })
    await expect(
      adapter.synthesize({ text: VIETNAMESE, voiceName: 'vi-VN-HoaiMyNeural', outputPath: path.join(dir, 'voice.wav') }),
    ).rejects.toThrow(/Edge TTS thất bại/)
    expect(isRetryableTtsError(Object.assign(new Error('network'), { code: 'NETWORK' }))).toBe(true)
    expect(isRetryableTtsError(new Error('Edge TTS không trả WordBoundary. Không giả lập timestamps.'))).toBe(false)
  })

  it('does not call Edge from automated tests without an injected client', async () => {
    await expect(
      new EdgeTtsAdapter().synthesize({
        text: VIETNAMESE,
        voiceName: 'vi-VN-HoaiMyNeural',
        outputPath: path.join(os.tmpdir(), 'blocked.wav'),
      }),
    ).rejects.toThrow(/automated tests/)
  })

  it('converts injected audio to an audible WAV and uses file duration, not estimated metadata', async () => {
    const dir = await tempDir()
    const source = path.join(dir, 'tone.wav')
    await writeSineWav(source, 1.5)
    const audio = await (await import('node:fs/promises')).readFile(source)
    const output = path.join(dir, 'voice.wav')
    const adapter = new EdgeTtsAdapter(clientWithAudio(audio, 'wav', [
      { type: 'WordBoundary', offset: 400_000, duration: 2_200_000, text: 'Câu' },
      { type: 'WordBoundary', offset: 2_800_000, duration: 3_100_000, text: 'mực' },
      { type: 'WordBoundary', offset: 6_200_000, duration: 2_600_000, text: 'đêm' },
      { type: 'WordBoundary', offset: 9_200_000, duration: 1_800_000, text: 'ven' },
      { type: 'WordBoundary', offset: 11_400_000, duration: 3_600_000, text: 'bờ.' },
    ]))
    const result = await adapter.synthesize({
      text: VIETNAMESE,
      voiceName: 'vi-VN-HoaiMyNeural',
      outputPath: output,
    })
    const info = await stat(output)
    expect(info.size).toBeGreaterThan(1000)
    expect(result.durationMs).toBeGreaterThan(1200)
    expect(result.durationMs).toBeLessThan(1800)
    expect(result.words.map((word) => word.text).join(' ')).toContain('mực')
    expect(result.words.at(-1)!.offsetMs + result.words.at(-1)!.durationMs).toBeLessThanOrEqual(
      result.durationMs + WORD_BOUNDARY_SLACK_MS,
    )
  })

  it('fails when WordBoundary overruns the real audio duration', async () => {
    const dir = await tempDir()
    const source = path.join(dir, 'short.wav')
    await writeSineWav(source, 0.4)
    const audio = await (await import('node:fs/promises')).readFile(source)
    const adapter = new EdgeTtsAdapter(clientWithAudio(audio, 'wav', [
      { type: 'WordBoundary', offset: 0, duration: 20_000_000, text: 'Câu' },
    ]))
    await expect(
      adapter.synthesize({
        text: 'Câu',
        voiceName: 'vi-VN-HoaiMyNeural',
        outputPath: path.join(dir, 'voice.wav'),
      }),
    ).rejects.toThrow(/vượt thời lượng audio/)
  })

  async function tempDir() {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'fcs-edge-'))
    dirs.push(dir)
    return dir
  }
})

function clientWithAudio(
  audio: Buffer,
  format: string,
  wordBoundaries: { type: string; offset: number; duration: number; text: string }[],
): EdgeTtsClient {
  return {
    generate: async () => ({ audio, format, wordBoundaries, duration: 99 }),
  }
}

function writeSineWav(filePath: string, seconds: number) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || 'ffmpeg',
      ['-y', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`, '-c:a', 'pcm_s16le', '-ar', '16000', '-ac', '1', filePath],
      { windowsHide: true },
    )
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`Không tạo được sine fixture (ffmpeg ${code}).`))
    })
  })
}
