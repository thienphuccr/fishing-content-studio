import type { SubtitleCue } from './ass-subtitles'
import type { TtsWord } from '../tts/tts.types'
import { buildCues } from './ass-subtitles'
import { MAX_SCENE_DURATION_SEC } from './script-render'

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

export function buildSceneEffectiveDurationSec(baseDurationSec: number, audioDurationMs: number) {
  const audioSec = audioDurationMs / 1000
  const effective = Math.max(baseDurationSec, audioSec)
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