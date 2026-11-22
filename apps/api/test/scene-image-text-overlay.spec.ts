import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, beforeAll } from 'vitest'
import { buildSceneOverlayFilterChain, applySceneTextOverlayToPng } from '../src/modules/image-generation/scene-image-text-overlay'
import { buildSceneTextOverlayCopy } from '../src/modules/image-generation/scene-image-text-content'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { DEFAULT_IMAGE_HEIGHT, DEFAULT_IMAGE_WIDTH } from '../src/modules/image-generation/image.types'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'

describe('scene image text overlay render (5.8.19)', () => {
  let hasFfmpeg = false

  beforeAll(async () => {
    const runner = new FfmpegRunner()
    hasFfmpeg = await runner.assertAvailable().then(
      () => true,
      () => false,
    )
  })

  it('builds ffmpeg filter chain with scene badge and headline', () => {
    const copy = buildSceneTextOverlayCopy({
      screenText: 'Thử đổi chỗ khi nắng gắt',
      narration: 'Cá tìm vùng nước mát.',
    })
    const chain = buildSceneOverlayFilterChain({ sceneOrder: 3, copy })
    expect(chain).toMatch(/drawbox/)
    expect(chain).toMatch(/drawtext=.*text='3'/)
    expect(chain).toMatch(/0xFFD200@1/)
    expect(chain).not.toMatch(/17\.5/)
    expect(chain).not.toMatch(/\* 16/)
    expect(chain).toMatch(/fontcolor=0xFFD200/)
  })

  it('Vietnamese headline uses single drawtext line without char-width offsets', () => {
    const copy = buildSceneTextOverlayCopy({
      screenText: 'Giữa trưa nắng gắt: cá tìm vùng nước mát ven bờ hồ',
      narration: 'Mẹo nhỏ khi thời tiết oi bức.',
    })
    const chain = buildSceneOverlayFilterChain({ sceneOrder: 1, copy })
    const headlineDraws = chain.match(/drawtext=[^,]*Giữa trưa/g) ?? []
    expect(headlineDraws.length).toBeGreaterThanOrEqual(1)
    expect(chain).not.toMatch(/x=\d+:y=.*fontsize=34.*\n.*x=\d+.*17/)
  })

  it('produces 1080x1920 png with overlay when ffmpeg available', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    const copy = buildSceneTextOverlayCopy({
      screenText: 'Góc bóng râm, cá dễ vào mồi',
      narration: 'Vùng sát bờ có bóng râm thường có thức ăn tự nhiên.',
    })
    const png = createFakePng(DEFAULT_IMAGE_WIDTH, DEFAULT_IMAGE_HEIGHT, 'overlay-test')
    const out = await applySceneTextOverlayToPng(png, { sceneOrder: 2, copy })
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'fcs-overlay-'))
    const file = path.join(tmp, 'o.png')
    try {
      await writeFile(file, out)
      const runner = new FfmpegRunner()
      const probe = await runner.probe(file)
      expect(probe.width).toBe(DEFAULT_IMAGE_WIDTH)
      expect(probe.height).toBe(DEFAULT_IMAGE_HEIGHT)
      expect(out.length).toBeGreaterThan(png.length)
    } finally {
      await rm(tmp, { recursive: true, force: true })
    }
  })
})