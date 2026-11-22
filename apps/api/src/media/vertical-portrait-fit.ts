/** Portrait canvas for SCRIPT_IMAGES (9:16). */
export const PORTRAIT_W = 1080
export const PORTRAIT_H = 1920
export const SCRIPT_IMAGES_FPS = 30
/** Max Ken Burns zoom delta over scene duration (e.g. 0.02 = 2%). */
export const KEN_BURNS_ZOOM_MAX = 0.02

/** Blur background + centered foreground; no stretch, no black bars. */
export function portraitBlurPadFilterGraph(outLabel = ''): string {
  const tail = outLabel ? outLabel : ''
  return `[0:v]split=2[fg][bg];[bg]scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=increase,crop=${PORTRAIT_W}:${PORTRAIT_H},gblur=sigma=25[blurred];[fg]scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=decrease[scaled];[blurred][scaled]overlay=(W-w)/2:(H-h)/2${tail}`
}

export function kenBurnsZoompanFilter(frames: number, fps = SCRIPT_IMAGES_FPS): string {
  const n = Math.max(1, frames)
  return `zoompan=z='1+${KEN_BURNS_ZOOM_MAX}*on/${n}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=${n}:s=${PORTRAIT_W}x${PORTRAIT_H}:fps=${fps}`
}

export function isExactPortraitCanvas(width: number, height: number): boolean {
  return width === PORTRAIT_W && height === PORTRAIT_H
}

/** FFmpeg -vf graph for one SCRIPT_IMAGES Ken Burns segment. */
export function buildScriptImagesKenBurnsFilter(input: {
  width: number
  height: number
  frames: number
  fps?: number
}): string {
  const fps = input.fps ?? SCRIPT_IMAGES_FPS
  const zoom = kenBurnsZoompanFilter(input.frames, fps)
  if (isExactPortraitCanvas(input.width, input.height)) {
    return `${zoom},format=yuv420p`
  }
  return `${portraitBlurPadFilterGraph('[canvas]')};[canvas]${zoom},format=yuv420p`
}

/** Single-frame normalization to PNG (upload / AI postprocess). */
export function portraitBlurPadStillFilter(): string {
  return portraitBlurPadFilterGraph('[v]')
}