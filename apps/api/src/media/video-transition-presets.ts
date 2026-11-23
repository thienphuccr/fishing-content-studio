import {
  PORTRAIT_H,
  PORTRAIT_W,
  SCRIPT_IMAGES_FPS,
  isExactPortraitCanvas,
  portraitBlurPadFilterGraph,
} from './vertical-portrait-fit'

export const VIDEO_TRANSITION_PRESETS = ['none', 'gentle', 'dynamic', 'light_rotate', 'random'] as const
export type VideoTransitionPreset = (typeof VIDEO_TRANSITION_PRESETS)[number]

export const DEFAULT_VIDEO_TRANSITION_PRESET: VideoTransitionPreset = 'gentle'

const PRESET_ALIASES: Record<string, VideoTransitionPreset> = {
  none: 'none',
  off: 'none',
  static: 'none',
  gentle: 'gentle',
  soft: 'gentle',
  dynamic: 'dynamic',
  fast: 'dynamic',
  light_rotate: 'light_rotate',
  rotate: 'light_rotate',
  random: 'random',
}

export function normalizeVideoTransitionPreset(raw?: string | null): VideoTransitionPreset {
  const key = (raw ?? '').trim().toLowerCase()
  if (!key) return DEFAULT_VIDEO_TRANSITION_PRESET
  return PRESET_ALIASES[key] ?? DEFAULT_VIDEO_TRANSITION_PRESET
}

/** Gentle: ảnh tĩnh trong cảnh; chuyển cảnh bằng xfade (không zoompan). */
export const GENTLE_XFADE_SEC = 0.55

/** Crossfade duration between scenes (seconds); audio stays hard-cut — video pads compensate. */
export function transitionOverlapSec(preset: VideoTransitionPreset): number {
  if (preset === 'none') return 0
  if (preset === 'gentle') return GENTLE_XFADE_SEC
  if (preset === 'dynamic') return 0.42
  return 0.38
}

/** Extra tail on non-final scenes — overlap for xfade without changing total duration. */
export function sceneVideoLeadTrailSec(
  preset: VideoTransitionPreset,
  sceneIndex: number,
  sceneCount: number,
): { lead: number; trail: number } {
  const t = transitionOverlapSec(preset)
  if (t <= 0 || sceneCount <= 1) return { lead: 0, trail: 0 }
  if (sceneIndex === sceneCount - 1) return { lead: 0, trail: 0 }
  return { lead: 0, trail: t }
}

export function sceneVideoFileDurationSec(
  contentDurationSec: number,
  preset: VideoTransitionPreset,
  sceneIndex: number,
  sceneCount: number,
): number {
  const { lead, trail } = sceneVideoLeadTrailSec(preset, sceneIndex, sceneCount)
  return Math.max(0.2, contentDurationSec + lead + trail)
}

/**
 * xfade offset phải &lt; duration stream trái. Join 0: bắt đầu ở cuối nội dung cảnh đầu (d0).
 * Join sau: bắt đầu t giây trước cuối video đã ghép (tránh offset = duration → FFmpeg -22).
 */
export function xfadeOffsetSec(
  joinIndex: number,
  contentDurationsSec: number[],
  transitionSec: number,
): number {
  const through = contentDurationsSec.slice(0, joinIndex + 1).reduce((sum, value) => sum + value, 0)
  if (joinIndex === 0) {
    return Math.max(0.05, contentDurationsSec[0] ?? through)
  }
  return Math.max(0.05, through - transitionSec)
}

const RANDOM_XFADE_POOL = ['fade', 'slideleft', 'slideright', 'wipeleft'] as const

export function resolveSceneMotionPreset(
  preset: VideoTransitionPreset,
  sceneIndex: number,
  jobSeed: string,
): Exclude<VideoTransitionPreset, 'random' | 'none'> {
  if (preset === 'random') {
    void sceneIndex
    void jobSeed
    return 'gentle'
  }
  if (preset === 'none') return 'gentle'
  return preset
}

export function resolveXfadeTransition(
  preset: VideoTransitionPreset,
  joinIndex: number,
  jobSeed: string,
  previous?: string,
): string {
  if (preset === 'none') return 'fade'
  if (preset === 'gentle' || preset === 'light_rotate') return 'fade'
  if (preset === 'dynamic') {
    return joinIndex % 2 === 0 ? 'slideleft' : 'slideright'
  }
  const hash = hashSeed(`${jobSeed}:xfade:${joinIndex}`)
  let pick = RANDOM_XFADE_POOL[hash % RANDOM_XFADE_POOL.length]
  if (previous && pick === previous) {
    pick = RANDOM_XFADE_POOL[(hash + 1) % RANDOM_XFADE_POOL.length]
  }
  return pick
}

export function buildXfadeFilterComplex(
  inputCount: number,
  contentDurationsSec: number[],
  preset: VideoTransitionPreset,
  transitionSec: number,
  jobSeed: string,
): string {
  if (inputCount <= 1 || transitionSec <= 0) return ''
  const parts: string[] = []
  let last = '0:v'
  let prevTransition: string | undefined
  for (let join = 0; join < inputCount - 1; join++) {
    const next = `${join + 1}:v`
    const out = join === inputCount - 2 ? 'vout' : `vx${join}`
    const name = resolveXfadeTransition(preset, join, jobSeed, prevTransition)
    prevTransition = name
    const offset = xfadeOffsetSec(join, contentDurationsSec, transitionSec).toFixed(3)
    const dur = transitionSec.toFixed(3)
    parts.push(`[${last}][${next}]xfade=transition=${name}:duration=${dur}:offset=${offset}[${out}]`)
    last = out
  }
  return parts.join(';')
}

function hashSeed(value: string): number {
  let h = 0
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0
  return h
}

function stillPortraitFilter(): string {
  return `scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=increase,crop=${PORTRAIT_W}:${PORTRAIT_H},fps=${SCRIPT_IMAGES_FPS},format=yuv420p`
}

/** Ảnh đứng yên trong cảnh; khác biệt preset chỉ ở xfade giữa cảnh. */
export function buildStaticInSceneVideoFilter(width: number, height: number): string {
  if (isExactPortraitCanvas(width, height)) return stillPortraitFilter()
  return `${portraitBlurPadFilterGraph('[v]')};[v]${stillPortraitFilter()}`
}

/** @deprecated alias — Gentle dùng buildStaticInSceneVideoFilter */
export function buildGentleSceneMotionFilter(
  _frames: number,
  _fps: number,
  _sceneIndex: number,
  width: number,
  height: number,
): string {
  return buildStaticInSceneVideoFilter(width, height)
}

export function buildSceneSegmentVideoFilter(input: {
  preset: VideoTransitionPreset
  sceneIndex: number
  sceneCount: number
  width: number
  height: number
  frames: number
  fps?: number
  jobSeed?: string
}): string {
  void input.frames
  void input.fps
  const motionPreset =
    input.preset === 'none'
      ? null
      : resolveSceneMotionPreset(input.preset, input.sceneIndex, input.jobSeed ?? 'job')

  if (input.preset === 'none' || !motionPreset) {
    if (isExactPortraitCanvas(input.width, input.height)) return stillPortraitFilter()
    return `${portraitBlurPadFilterGraph('[v]')};[v]${stillPortraitFilter()}`
  }

  return buildStaticInSceneVideoFilter(input.width, input.height)
}

/** Giữ export — in-scene tĩnh; tên preset chỉ ảnh hưởng xfade. */
export function buildLightRotateSceneMotionFilter(
  _frames: number,
  _fps: number,
  _sceneIndex: number,
  width: number,
  height: number,
): string {
  return buildStaticInSceneVideoFilter(width, height)
}