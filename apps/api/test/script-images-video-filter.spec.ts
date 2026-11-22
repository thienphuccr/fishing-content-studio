import { describe, expect, it } from 'vitest'
import {
  KEN_BURNS_ZOOM_MAX,
  PORTRAIT_H,
  PORTRAIT_W,
  SCRIPT_IMAGES_FPS,
  buildScriptImagesKenBurnsFilter,
  kenBurnsZoompanFilter,
  portraitBlurPadFilterGraph,
  portraitBlurPadStillFilter,
} from '../src/media/vertical-portrait-fit'

describe('SCRIPT_IMAGES video filter (5.8.3)', () => {
  const frames = 60

  it('uses blur-pad for non–9:16 sources and skips extra crop on exact canvas', () => {
    const wide = buildScriptImagesKenBurnsFilter({ width: 1280, height: 720, frames })
    expect(wide).toContain('force_original_aspect_ratio=decrease')
    expect(wide).toContain('gblur')
    expect(wide).not.toMatch(/^scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan/)
    const exact = buildScriptImagesKenBurnsFilter({ width: PORTRAIT_W, height: PORTRAIT_H, frames })
    expect(exact).not.toContain('gblur')
    expect(exact).not.toContain('split=2')
    expect(exact).not.toContain('increase,crop')
  })

  it('limits Ken Burns zoom and does not pan horizontally', () => {
    const zoom = kenBurnsZoompanFilter(frames, SCRIPT_IMAGES_FPS)
    expect(zoom).toContain(`1+${KEN_BURNS_ZOOM_MAX}*on/${frames}`)
    expect(zoom).not.toContain('0.06')
    expect(zoom).not.toContain('sin(on')
    expect(zoom).not.toContain('+18')
    expect(zoom).not.toContain('-18')
    expect(zoom).toContain("x='(iw-iw/zoom)/2'")
  })

  it('keeps 1080x1920 output and 30fps', () => {
    const filter = buildScriptImagesKenBurnsFilter({ width: 900, height: 1600, frames })
    expect(filter).toContain(`s=${PORTRAIT_W}x${PORTRAIT_H}`)
    expect(filter).toContain(`fps=${SCRIPT_IMAGES_FPS}`)
  })

  it('still frame normalization uses blur pad without black pad', () => {
    const vf = portraitBlurPadStillFilter()
    expect(vf).toContain('[v]')
    expect(vf).toContain('decrease')
    expect(vf).not.toContain('pad=')
    expect(vf).not.toContain('color=black')
  })
})