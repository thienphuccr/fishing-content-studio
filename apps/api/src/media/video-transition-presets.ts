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

/** Gentle only — đủ nhận ra trên điện thoại, không như dynamic. */
export const GENTLE_ZOOM_DELTA = 0.08
export const GENTLE_PAN_PX = 40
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
    const styles = ['gentle', 'dynamic', 'light_rotate'] as const
    const hash = hashSeed(`${jobSeed}:motion:${sceneIndex}`)
    return styles[hash % styles.length]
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

function portraitBaseThenMotion(motion: string, width: number, height: number): string {
  if (isExactPortraitCanvas(width, height)) {
    return `${motion},format=yuv420p`
  }
  return `${portraitBlurPadFilterGraph('[canvas]')};[canvas]${motion},format=yuv420p`
}

/** Ken Burns rõ hơn preset legacy 2%: zoom xen kẽ + pan chậm, vẫn giữ khung 9:16. */
export function buildGentleSceneMotionFilter(
  frames: number,
  fps: number,
  sceneIndex: number,
  width: number,
  height: number,
): string {
  const n = Math.max(1, frames)
  const zoomIn = sceneIndex % 2 === 0
  const delta = GENTLE_ZOOM_DELTA
  const zExpr = zoomIn ? `1+${delta}*on/${n}` : `1+${delta}-${delta}*on/${n}`
  const panSign = zoomIn ? 1 : -1
  const panX = GENTLE_PAN_PX
  const panY = Math.round(GENTLE_PAN_PX * 0.35)
  const motion = `zoompan=z='${zExpr}':x='(iw-iw/zoom)/2+${panSign}*${panX}*sin(PI*on/${n})':y='(ih-ih/zoom)/2+${panY}*sin(PI*on/${n})':d=${n}:s=${PORTRAIT_W}x${PORTRAIT_H}:fps=${fps}`
  return portraitBaseThenMotion(motion, width, height)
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
  const fps = input.fps ?? SCRIPT_IMAGES_FPS
  const n = Math.max(1, input.frames)
  const motionPreset =
    input.preset === 'none'
      ? null
      : resolveSceneMotionPreset(input.preset, input.sceneIndex, input.jobSeed ?? 'job')

  if (input.preset === 'none' || !motionPreset) {
    if (isExactPortraitCanvas(input.width, input.height)) return stillPortraitFilter()
    return `${portraitBlurPadFilterGraph('[v]')};[v]${stillPortraitFilter()}`
  }

  if (motionPreset === 'gentle') {
    return buildGentleSceneMotionFilter(n, fps, input.sceneIndex, input.width, input.height)
  }

  if (motionPreset === 'dynamic') {
    const zoomMax = 0.05
    const motion = `zoompan=z='1+${zoomMax}*on/${n}':x='(iw-iw/zoom)/2+32*sin(2*PI*on/${n})':y='(ih-ih/zoom)/2':d=${n}:s=${PORTRAIT_W}x${PORTRAIT_H}:fps=${fps}`
    return portraitBaseThenMotion(motion, input.width, input.height)
  }

  return buildLightRotateSceneMotionFilter(n, fps, input.sceneIndex, input.width, input.height)
}

/** Lắc nhẹ bằng zoompan (không filter rotate — rotate không hỗ trợ biến `on`, gây FFmpeg -22). */
export function buildLightRotateSceneMotionFilter(
  frames: number,
  fps: number,
  sceneIndex: number,
  width: number,
  height: number,
): string {
  const n = Math.max(1, frames)
  const sway = sceneIndex % 2 === 0 ? 1 : -1
  const motion = `zoompan=z='1+0.03*sin(2*PI*on/${n})':x='(iw-iw/zoom)/2+${sway * 26}*sin(1.5*PI*on/${n})':y='(ih-ih/zoom)/2+18*sin(2*PI*on/${n})':d=${n}:s=${PORTRAIT_W}x${PORTRAIT_H}:fps=${fps}`
  return portraitBaseThenMotion(motion, width, height)
}