import { INTER_SCENE_PAUSE_SEC } from '@fcs/shared'
import type { SubtitleCue } from './ass-subtitles'
import type { TtsWord } from '../tts/tts.types'
import { buildCues } from './ass-subtitles'
import { MAX_SCENE_DURATION_SEC, MIN_SCENE_DURATION_SEC } from './script-render'

/** Nghỉ cuối video sau lời thoại cảnh cuối (mặc định = khoảng nghỉ giữa cảnh). */
export const SCENE_END_TAIL_SEC = INTER_SCENE_PAUSE_SEC

export type SceneTimingEntry = {
  sceneOrder: number
  durationSec: number
  offsetMs: number
  voiceFile: string | null
  hasNarration: boolean
  baseDurationSec: number
}

export type ScriptTimingPlan = {
  totalDurationMs: number
  extendedScenes: number[]
  scenes: SceneTimingEntry[]
}

export function shiftCuesToTimeline(cues: SubtitleCue[], offsetMs: number, capMs: number) {
  return cues.map((cue) => ({
    ...cue,
    startMs: cue.startMs + offsetMs,
    endMs: Math.min(cue.endMs + offsetMs, capMs),
  }))
}

export type SceneDurationFromAudioOptions = {
  /** Cảnh cuối — dùng tail ngắn thay vì khoảng nghỉ giữa cảnh. */
  isLastScene?: boolean
  words?: TtsWord[]
  interScenePauseSec?: number
  sceneEndTailSec?: number
}

export function speechEndMsFromWords(words: TtsWord[]): number {
  if (!words.length) return 0
  return words.reduce((max, word) => Math.max(max, word.offsetMs + word.durationMs), 0)
}

/** Trừ phần silence đã có trong file TTS để không cộng padding hai lần. */
export function resolvePostSpeechPadSec(
  audioDurationMs: number,
  words: TtsWord[] | undefined,
  isLastScene: boolean,
  interScenePauseSec: number,
  sceneEndTailSec: number,
): number {
  const configured = isLastScene ? sceneEndTailSec : interScenePauseSec
  if (!words?.length) return configured
  const trailingMs = Math.max(0, audioDurationMs - speechEndMsFromWords(words))
  const naturalSec = trailingMs / 1000
  return Math.max(0, configured - naturalSec)
}

/**
 * Timeline render theo audio TTS thực tế + nghỉ ngắn; không kéo cảnh tới `duration` ước tính của script.
 * Vẫn mở rộng khi audio dài hơn duration gốc (không cắt).
 */
export function buildSceneEffectiveDurationSec(
  baseDurationSec: number,
  audioDurationMs: number,
  options?: SceneDurationFromAudioOptions,
): number {
  const audioSec = audioDurationMs / 1000
  const interScenePauseSec = options?.interScenePauseSec ?? INTER_SCENE_PAUSE_SEC
  const sceneEndTailSec = options?.sceneEndTailSec ?? SCENE_END_TAIL_SEC
  const padSec = resolvePostSpeechPadSec(
    audioDurationMs,
    options?.words,
    options?.isLastScene ?? false,
    interScenePauseSec,
    sceneEndTailSec,
  )
  let effective = audioSec + padSec
  if (audioSec > baseDurationSec) {
    effective = Math.max(effective, audioSec)
  }
  effective = Math.max(effective, audioSec, MIN_SCENE_DURATION_SEC)
  if (effective > MAX_SCENE_DURATION_SEC) {
    throw new Error(
      `Cảnh cần ${effective.toFixed(2)}s (lời thoại ~${audioSec.toFixed(2)}s, duration gốc ${baseDurationSec}s) vượt tối đa ${MAX_SCENE_DURATION_SEC}s.`,
    )
  }
  return effective
}

export function buildGlobalCuesFromSceneTts(
  words: TtsWord[],
  sceneOffsetMs: number,
  ttsDurationMs: number,
  sceneCapMs: number,
) {
  const local = buildCues(words, ttsDurationMs)
  return shiftCuesToTimeline(local, sceneOffsetMs, sceneCapMs)
}