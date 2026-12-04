export const DEFAULT_TTS_VOICE = 'vi-VN-HoaiMyNeural'
export const MAX_NARRATION_CHARS = 800
export const TTS_ADAPTER = Symbol('TTS_ADAPTER')

export type TtsWord = {
  text: string
  offsetMs: number
  durationMs: number
}

export type TtsInput = {
  text: string
  voiceName: string
  outputPath: string
}

export type TtsResult = {
  audioPath: string
  durationMs: number
  words: TtsWord[]
}

export interface TtsAdapter {
  synthesize(input: TtsInput): Promise<TtsResult>
}

export function hasNarration(value: string | null | undefined) {
  return Boolean(value?.trim())
}

export function ticksToMs(ticks: number) {
  return Math.max(0, Math.round(Number(ticks) / 10_000))
}

export function ttsTimeoutMs() {
  const raw = Number(process.env.TTS_TIMEOUT_MS)
  return Number.isFinite(raw) && raw > 0 ? raw : 60_000
}

export const EDGE_TTS_MAX_RETRY_COUNT = 2

export function ttsMaxRetries() {
  const raw = Number(process.env.TTS_MAX_RETRIES)
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 5) : 2
}

/** Tối đa 3 lần gọi Edge (1 lần đầu + 2 retry). */
export function edgeTtsMaxRetries() {
  return Math.min(ttsMaxRetries(), EDGE_TTS_MAX_RETRY_COUNT)
}
