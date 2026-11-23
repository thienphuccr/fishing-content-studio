import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { createFakePng } from '../src/modules/image-generation/png-writer'
import { PORTRAIT_H, PORTRAIT_W } from '../src/media/vertical-portrait-fit'
import {
  buildXfadeFilterComplex,
  sceneVideoFileDurationSec,
  transitionOverlapSec,
} from '../src/media/video-transition-presets'
import { FfmpegRunner } from '../src/modules/video-jobs/ffmpeg.runner'

const ALL_PRESETS = ['none', 'gentle', 'dynamic', 'light_rotate', 'random'] as const

describe('gentle preset FFmpeg smoke', () => {
  let runner: FfmpegRunner
  let hasFfmpeg = false
  let tmpDir: string

  beforeAll(async () => {
    runner = new FfmpegRunner()
    try {
      await runner.assertAvailable()
      await runner.assertXfadeAvailable()
      hasFfmpeg = true
    } catch {
      hasFfmpeg = false
    }
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-gentle-smoke-'))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined)
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'fcs-gentle-smoke-'))
  })

  it('renders one segment for each motion preset', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    for (const preset of ALL_PRESETS) {
      const image = path.join(tmpDir, `${preset}.png`)
      await writeFile(image, createFakePng(PORTRAIT_W, PORTRAIT_H, preset))
      const seg = path.join(tmpDir, `${preset}.mp4`)
      await runner.renderScriptSceneVideoSegment({
        imagePath: image,
        outputPath: seg,
        contentDurationSec: 2,
        sceneIndex: 0,
        sceneCount: 2,
        preset,
        jobSeed: `preset-${preset}`,
      })
      const probe = await runner.probe(seg)
      expect(probe.width).toBe(PORTRAIT_W)
      expect(probe.height).toBe(PORTRAIT_H)
    }
  })

  it.each(ALL_PRESETS)('preset %s stays visually stable mid-scene (no zoompan)', async (preset) => {
    if (!hasFfmpeg) return
    const image = path.join(tmpDir, `stable-${preset}.png`)
    await writeFile(image, createFakePng(PORTRAIT_W, PORTRAIT_H, `stable-${preset}`))
    const seg = path.join(tmpDir, `stable-${preset}.mp4`)
    await runner.renderScriptSceneVideoSegment({
      imagePath: image,
      outputPath: seg,
      contentDurationSec: 2.5,
      sceneIndex: 0,
      sceneCount: 2,
      preset,
      jobSeed: `stable-${preset}`,
    })
    expect(await cropSignature(runner, seg, 0.4)).toBe(await cropSignature(runner, seg, 1.8))
  })

  it('two-scene gentle: static frames, smooth fade, 1080x1920@30', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    const durations = [2, 2]
    const t = transitionOverlapSec('gentle')
    const graph = buildXfadeFilterComplex(2, durations, 'gentle', t, 'job-gentle')
    expect(graph).toContain('xfade=transition=fade')
    expect(graph).toContain(`duration=${t.toFixed(3)}`)

    const aImg = path.join(tmpDir, 'a.png')
    const bImg = path.join(tmpDir, 'b.png')
    await writeFile(aImg, createFakePng(PORTRAIT_W, PORTRAIT_H, 'xfade-a'))
    await writeFile(bImg, createFakePng(PORTRAIT_W, PORTRAIT_H, 'xfade-b'))
    const segA = path.join(tmpDir, 'seg-a.mp4')
    const segB = path.join(tmpDir, 'seg-b.mp4')
    await runner.renderScriptSceneVideoSegment({
      imagePath: aImg,
      outputPath: segA,
      contentDurationSec: durations[0]!,
      sceneIndex: 0,
      sceneCount: 2,
      preset: 'gentle',
      jobSeed: 'job-gentle',
    })
    await runner.renderScriptSceneVideoSegment({
      imagePath: bImg,
      outputPath: segB,
      contentDurationSec: durations[1]!,
      sceneIndex: 1,
      sceneCount: 2,
      preset: 'gentle',
      jobSeed: 'job-gentle',
    })
    const segProbe = await runner.probe(segA)
    expect(segProbe.width).toBe(PORTRAIT_W)
    expect(segProbe.height).toBe(PORTRAIT_H)
    expect(await cropSignature(runner, segA, 0.3)).toBe(await cropSignature(runner, segA, 1.5))

    const list = path.join(tmpDir, 'concat.txt')
    const out = path.join(tmpDir, 'merged.mp4')
    await runner.concatScriptSceneVideos({
      segmentPaths: [segA, segB],
      contentDurationsSec: durations,
      preset: 'gentle',
      jobSeed: 'job-gentle',
      listPath: list,
      outputPath: out,
    })
    const probe = await runner.probe(out)
    expect(probe.width).toBe(PORTRAIT_W)
    expect(probe.height).toBe(PORTRAIT_H)
    expect(probe.frameRate).toBe(30)
    expect(probe.durationMs).toBeGreaterThanOrEqual(3900)
    expect(probe.durationMs).toBeLessThanOrEqual(4100)
    const beforeJoin = path.join(tmpDir, 'before.raw')
    const inJoin = path.join(tmpDir, 'join.raw')
    await extractRawFrame(runner, out, 1.7, beforeJoin)
    await extractRawFrame(runner, out, 2.1, inJoin)
    expect(hashFile(await readFile(beforeJoin))).not.toBe(hashFile(await readFile(inJoin)))
    const blackish = await meanLuma(runner, out, 2)
    expect(blackish).toBeGreaterThan(8)
  })

  it.each(['dynamic', 'light_rotate', 'random'] as const)(
    'two-scene %s concat: static in-scene, xfade ok',
    async (preset) => {
      if (!hasFfmpeg) return
      const durations = [2, 2]
      const t = transitionOverlapSec(preset)
      const aImg = path.join(tmpDir, `${preset}-a.png`)
      const bImg = path.join(tmpDir, `${preset}-b.png`)
      await writeFile(aImg, createFakePng(PORTRAIT_W, PORTRAIT_H, `${preset}-a`))
      await writeFile(bImg, createFakePng(PORTRAIT_W, PORTRAIT_H, `${preset}-b`))
      const segA = path.join(tmpDir, `${preset}-seg-a.mp4`)
      const segB = path.join(tmpDir, `${preset}-seg-b.mp4`)
      const jobSeed = `two-${preset}`
      await runner.renderScriptSceneVideoSegment({
        imagePath: aImg,
        outputPath: segA,
        contentDurationSec: durations[0]!,
        sceneIndex: 0,
        sceneCount: 2,
        preset,
        jobSeed,
      })
      await runner.renderScriptSceneVideoSegment({
        imagePath: bImg,
        outputPath: segB,
        contentDurationSec: durations[1]!,
        sceneIndex: 1,
        sceneCount: 2,
        preset,
        jobSeed,
      })
      const out = path.join(tmpDir, `${preset}-merged.mp4`)
      await runner.concatScriptSceneVideos({
        segmentPaths: [segA, segB],
        contentDurationsSec: durations,
        preset,
        jobSeed,
        listPath: path.join(tmpDir, `${preset}-list.txt`),
        outputPath: out,
      })
      const probe = await runner.probe(out)
      expect(probe.width).toBe(PORTRAIT_W)
      expect(probe.height).toBe(PORTRAIT_H)
      expect(probe.frameRate).toBe(30)
      const f0 = sceneVideoFileDurationSec(durations[0]!, preset, 0, 2)
      const f1 = sceneVideoFileDurationSec(durations[1]!, preset, 1, 2)
      const expectedMs = Math.round((f0 + f1 - t) * 1000)
      expect(probe.durationMs).toBeGreaterThanOrEqual(expectedMs - 150)
      expect(probe.durationMs).toBeLessThanOrEqual(expectedMs + 150)
      const blackish = await meanLuma(runner, out, durations[0]! - t * 0.5)
      expect(blackish).toBeGreaterThan(8)
    },
  )

  it('concatenates three gentle scenes without xfade EINVAL', async ({ skip }) => {
    if (!hasFfmpeg) skip()
    const durations = [1.5, 2, 1.5]
    const segments: string[] = []
    for (let i = 0; i < 3; i++) {
      const img = path.join(tmpDir, `s${i}.png`)
      await writeFile(img, createFakePng(PORTRAIT_W, PORTRAIT_H, `three-${i}`))
      const seg = path.join(tmpDir, `seg-${i}.mp4`)
      await runner.renderScriptSceneVideoSegment({
        imagePath: img,
        outputPath: seg,
        contentDurationSec: durations[i]!,
        sceneIndex: i,
        sceneCount: 3,
        preset: 'gentle',
        jobSeed: 'three-scenes',
      })
      segments.push(seg)
    }
    const out = path.join(tmpDir, 'three.mp4')
    await runner.concatScriptSceneVideos({
      segmentPaths: segments,
      contentDurationsSec: durations,
      preset: 'gentle',
      jobSeed: 'three-scenes',
      listPath: path.join(tmpDir, 'list.txt'),
      outputPath: out,
    })
    const probe = await runner.probe(out)
    const totalMs = durations.reduce((s, d) => s + d, 0) * 1000
    expect(probe.durationMs).toBeGreaterThan(totalMs * 0.85)
    expect(probe.durationMs).toBeLessThan(totalMs * 1.05)
  })
})

function hashFile(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}

async function cropSignature(runner: FfmpegRunner, videoPath: string, atSec: number) {
  const bin = runner.ffmpegBin()
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    const args = [
      '-ss',
      atSec.toFixed(3),
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-vf',
      'crop=200:200:440:860,scale=32:32',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'gray',
      '-',
    ]
    const child = spawn(bin, args, { windowsHide: true })
    child.stdout.on('data', (d: Buffer) => chunks.push(d))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve(hashFile(Buffer.concat(chunks))) : reject(new Error(`crop sig ${code}`)),
    )
  })
}

async function meanLuma(runner: FfmpegRunner, videoPath: string, atSec: number): Promise<number> {
  const bin = runner.ffmpegBin()
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    const child = spawn(bin, [
      '-ss',
      atSec.toFixed(3),
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=32:32,format=gray',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'gray',
      '-',
    ], { windowsHide: true })
    child.stdout.on('data', (d: Buffer) => chunks.push(d))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`meanLuma ${code}`))
        return
      }
      const buf = Buffer.concat(chunks)
      if (!buf.length) {
        reject(new Error('empty luma'))
        return
      }
      const sum = buf.reduce((a, b) => a + b, 0)
      resolve(sum / buf.length)
    })
  })
}

async function extractRawFrame(runner: FfmpegRunner, videoPath: string, atSec: number, outPath: string) {
  const bin = runner.ffmpegBin()
  return new Promise<void>((resolve, reject) => {
    const args = [
      '-y',
      '-ss',
      atSec.toFixed(3),
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-s',
      `${PORTRAIT_W}x${PORTRAIT_H}`,
      outPath,
    ]
    const child = spawn(bin, args, { windowsHide: true })
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`extract frame ${code}`))))
  })
}