import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { assertAudibleWav, probeAudioDurationMs } from './tts-media'
import type { TtsResult, TtsWord } from './tts.types'

const CACHE_VERSION = 1

type SceneTtsCacheMeta = {
  v: typeof CACHE_VERSION
  textHash: string
  voiceName: string
  words: TtsWord[]
  durationMs: number
}

export function ttsSceneTextHash(text: string, voiceName: string) {
  return createHash('sha256').update(`${voiceName.trim()}\n${text.trim()}`).digest('hex')
}

export function ttsSceneCacheMetaPath(audioPath: string) {
  const dir = path.dirname(audioPath)
  const base = path.basename(audioPath, path.extname(audioPath))
  return path.join(dir, `${base}-tts.json`)
}

export async function loadValidSceneTtsCache(
  audioPath: string,
  text: string,
  voiceName: string,
): Promise<TtsResult | null> {
  const metaPath = ttsSceneCacheMetaPath(audioPath)
  try {
    await fs.access(audioPath)
    const raw = await fs.readFile(metaPath, 'utf8')
    const meta = JSON.parse(raw) as SceneTtsCacheMeta
    if (meta.v !== CACHE_VERSION) return null
    const voice = voiceName.trim()
    if (meta.voiceName !== voice) return null
    if (meta.textHash !== ttsSceneTextHash(text, voice)) return null
    await assertAudibleWav(audioPath)
    const durationMs = await probeAudioDurationMs(audioPath)
    if (Math.abs(durationMs - meta.durationMs) > 80) return null
    if (!meta.words?.length) return null
    return { audioPath, durationMs: meta.durationMs, words: meta.words }
  } catch {
    return null
  }
}

export async function persistSceneTtsCache(
  audioPath: string,
  text: string,
  voiceName: string,
  result: TtsResult,
) {
  const meta: SceneTtsCacheMeta = {
    v: CACHE_VERSION,
    textHash: ttsSceneTextHash(text, voiceName),
    voiceName: voiceName.trim(),
    words: result.words,
    durationMs: result.durationMs,
  }
  await fs.writeFile(ttsSceneCacheMetaPath(audioPath), JSON.stringify(meta), 'utf8')
}