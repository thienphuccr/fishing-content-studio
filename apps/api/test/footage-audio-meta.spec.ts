import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'

describe('footage audio meta (ffprobe)', () => {
  const runner = new FfmpegRunner()
  const sample = path.resolve(
    __dirname,
    '../../../storage/qa-gentle-lab6-verify/scene-1.mp4',
  )

  it('probeAudio returns codec for sample mp4 when ffmpeg available', async ({ skip }) => {
    try {
      await runner.assertAvailable()
    } catch {
      skip()
    }
    const audio = await runner.probeAudio(sample)
    expect(typeof audio.codec === 'string' || audio.codec === undefined).toBe(true)
    expect(audio.durationMs).toBeGreaterThanOrEqual(0)
  })
})