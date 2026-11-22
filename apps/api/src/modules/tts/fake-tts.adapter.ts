import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { TtsAdapter, TtsInput, TtsResult, TtsWord } from './tts.types'

export const FAKE_TTS_NARRATION = 'Câu mực đêm ven bờ.'

/** Explicit WordBoundary-like timings — not an even split of total duration. */
export const FAKE_TTS_WORDS: TtsWord[] = [
  { text: 'Câu', offsetMs: 40, durationMs: 220 },
  { text: 'mực', offsetMs: 280, durationMs: 310 },
  { text: 'đêm', offsetMs: 620, durationMs: 260 },
  { text: 'ven', offsetMs: 920, durationMs: 180 },
  { text: 'bờ.', offsetMs: 1140, durationMs: 360 },
]

export class FakeTtsAdapter implements TtsAdapter {
  async synthesize(input: TtsInput): Promise<TtsResult> {
    const fail = process.env.FAKE_TTS_FAIL
    if (fail === 'timeout') throw new Error('TTS quá thời gian.')
    if (fail === 'auth') throw new Error('401 Unauthorized: invalid subscription key.')
    if (fail === 'network') throw new Error('503 network temporarily unavailable')
    const text = input.text.trim()
    const words = wordsFor(text)
    const durationMs = Math.max(...words.map((word) => word.offsetMs + word.durationMs), 400)
    await writeSilenceWav(input.outputPath, durationMs)
    return { audioPath: input.outputPath, durationMs, words }
  }
}

function wordsFor(text: string): TtsWord[] {
  if (text === FAKE_TTS_NARRATION) return FAKE_TTS_WORDS
  const tokens = text.split(/\s+/).filter(Boolean)
  let cursor = 40
  return tokens.map((token) => {
    const durationMs = 80 + token.length * 55
    const word = { text: token, offsetMs: cursor, durationMs }
    cursor += durationMs + 40
    return word
  })
}

function writeSilenceWav(outputPath: string, durationMs: number) {
  const seconds = Math.max(0.4, durationMs / 1000)
  const ffmpeg = resolveFfmpeg()
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      ffmpeg,
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        `anullsrc=r=16000:cl=mono`,
        '-t',
        seconds.toFixed(3),
        '-c:a',
        'pcm_s16le',
        outputPath,
      ],
      { windowsHide: true },
    )
    child.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('Chưa cài FFmpeg để tạo audio fixture TTS.'))
        return
      }
      reject(error)
    })
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`Không tạo được WAV fixture (ffmpeg ${code}).`))
    })
  })
}

function resolveFfmpeg() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH
  if (process.platform === 'win32') {
    const packages = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages')
    try {
      for (const dir of fs.readdirSync(packages)) {
        if (!dir.startsWith('Gyan.FFmpeg')) continue
        const root = path.join(packages, dir)
        for (const nested of fs.readdirSync(root)) {
          const candidate = path.join(root, nested, 'bin', 'ffmpeg.exe')
          if (fs.existsSync(candidate)) return candidate
        }
      }
    } catch {
      // PATH
    }
  }
  return 'ffmpeg'
}
