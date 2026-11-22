import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { rasterToPortraitPng } from '../src/modules/image-generation/image-postprocess'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'
import { PORTRAIT_H, PORTRAIT_W, SCRIPT_IMAGES_FPS } from '../src/media/vertical-portrait-fit'

describe('SCRIPT_IMAGES FFmpeg smoke (5.8.3)', () => {
  let runner: FfmpegRunner
  let hasFfmpeg = false
  let tmpDir: string

  beforeAll(async () => {
    runner = new FfmpegRunner()
    hasFfmpeg = await ffmpegPresent(runner)
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-script-img-smoke-'))
  })

  afterEach(async () => {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined)
      tmpDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-script-img-smoke-'))
    }
  })

  it('rasterToPortraitPng fits landscape without cover-crop dimensions', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    const src = path.join(tmpDir, 'wide.png')
    await writeColorPng(src, 1280, 720)
    const png = await rasterToPortraitPng(await readFile(src), '.png', PORTRAIT_W, PORTRAIT_H)
    const out = path.join(tmpDir, 'norm.png')
    await writeFile(out, png)
    const probe = await runner.probe(out)
    expect(probe.width).toBe(PORTRAIT_W)
    expect(probe.height).toBe(PORTRAIT_H)
  })

  it('renderKenBurnsImageSegment outputs 1080x1920 @ 30fps with stable duration', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    const portrait = path.join(tmpDir, 'portrait.png')
    await writeColorPng(portrait, PORTRAIT_W, PORTRAIT_H)
    const out = path.join(tmpDir, 'segment.mp4')
    const durationSec = 2
    await runner.renderKenBurnsImageSegment({
      imagePath: portrait,
      outputPath: out,
      durationSec,
      sceneOrder: 2,
    })
    const probe = await runner.probe(out)
    expect(probe.width).toBe(PORTRAIT_W)
    expect(probe.height).toBe(PORTRAIT_H)
    expect(probe.durationMs).toBeGreaterThanOrEqual(1900)
    expect(probe.durationMs).toBeLessThanOrEqual(2100)
    const fps = probe.frameRate ?? SCRIPT_IMAGES_FPS
    expect(Math.round(fps)).toBe(SCRIPT_IMAGES_FPS)
  })

  it('renders landscape source via blur-pad Ken Burns path', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    const wide = path.join(tmpDir, 'wide-kb.png')
    const png = createFakePng(1280, 720, 'smoke-wide')
    await writeFile(wide, png)
    const out = path.join(tmpDir, 'wide-seg.mp4')
    await runner.renderKenBurnsImageSegment({
      imagePath: wide,
      outputPath: out,
      durationSec: 1,
      sceneOrder: 1,
    })
    const probe = await runner.probe(out)
    expect(probe.width).toBe(PORTRAIT_W)
    expect(probe.height).toBe(PORTRAIT_H)
  })
})

async function ffmpegPresent(runner: FfmpegRunner) {
  try {
    await runner.assertAvailable()
    return true
  } catch {
    return false
  }
}

function writeColorPng(filePath: string, width: number, height: number) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.env.FFMPEG_PATH || 'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        `color=c=#336699:s=${width}x${height}`,
        '-frames:v',
        '1',
        filePath,
      ],
      { windowsHide: true },
    )
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`Không tạo được PNG fixture (ffmpeg ${code}).`))
    })
  })
}