import fs from 'node:fs'
import path from 'node:path'
import { storageRoot } from '../modules/video-jobs/storage-paths'

export const SCRIPT_BGM_WEIGHT = 0.22
/** Amix sau concat — volume đã áp theo từng cảnh khi trích audio. */
export const SCRIPT_FOOTAGE_SOURCE_MIX_WEIGHT = 1

export function footageAudioVolumeLinear(percent: number) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)))
  return clamped / 100
}

/** Nhạc nền chung — env hoặc file shared trong storage / assets API. */
export function resolveScriptBackgroundMusicPath(): string | null {
  const fromEnv = process.env.SCRIPT_BACKGROUND_MUSIC_PATH?.trim()
  if (fromEnv && fs.existsSync(fromEnv)) return path.resolve(fromEnv)
  const candidates = [
    path.join(storageRoot(), 'shared', 'background-music.mp3'),
    path.join(storageRoot(), 'shared', 'background-music.m4a'),
    path.join(process.cwd(), 'assets', 'background-music.mp3'),
    path.join(process.cwd(), 'apps', 'api', 'assets', 'background-music.mp3'),
    path.join(process.cwd(), '..', 'apps', 'api', 'assets', 'background-music.mp3'),
  ]
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) return path.resolve(filePath)
  }
  return null
}

export function scriptBackgroundMusicEnabled() {
  if (process.env.SCRIPT_BACKGROUND_MUSIC === '0') return false
  return Boolean(resolveScriptBackgroundMusicPath())
}