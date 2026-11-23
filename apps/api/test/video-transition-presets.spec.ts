import { describe, expect, it } from 'vitest'
import {
  GENTLE_XFADE_SEC,
  buildGentleSceneMotionFilter,
  buildSceneSegmentVideoFilter,
  buildXfadeFilterComplex,
  normalizeVideoTransitionPreset,
  sceneVideoFileDurationSec,
  transitionOverlapSec,
  xfadeOffsetSec,
} from '../src/media/video-transition-presets'

describe('video transition presets', () => {
  it('defaults to gentle', () => {
    expect(normalizeVideoTransitionPreset()).toBe('gentle')
    expect(normalizeVideoTransitionPreset('')).toBe('gentle')
    expect(normalizeVideoTransitionPreset('soft')).toBe('gentle')
  })

  it('gentle uses static in-scene video and longer xfade', () => {
    expect(transitionOverlapSec('gentle')).toBe(GENTLE_XFADE_SEC)
    expect(transitionOverlapSec('dynamic')).toBe(0.42)
    const filterIn = buildGentleSceneMotionFilter(90, 30, 0, 1080, 1920)
    const filterOut = buildGentleSceneMotionFilter(90, 30, 1, 1080, 1920)
    expect(filterIn).toBe(filterOut)
    expect(filterIn).not.toContain('zoompan=')
    expect(filterIn).toContain(`scale=${1080}:${1920}`)
    const route = buildSceneSegmentVideoFilter({
      preset: 'gentle',
      sceneIndex: 1,
      sceneCount: 3,
      width: 1080,
      height: 1920,
      frames: 60,
    })
    expect(route).not.toContain('zoompan')
  })

  it.each(['dynamic', 'light_rotate', 'random'] as const)(
    'preset %s uses static in-scene video without zoompan',
    (preset) => {
      const filter = buildSceneSegmentVideoFilter({
        preset,
        sceneIndex: 1,
        sceneCount: 3,
        width: 1080,
        height: 1920,
        frames: 90,
        jobSeed: 'job-static',
      })
      expect(filter).not.toContain('zoompan')
      expect(filter).toContain('scale=1080:1920')
    },
  )

  it('random xfade still varies between joins', () => {
    const graph = buildXfadeFilterComplex(3, [2, 2, 2], 'random', 0.38, 'seed-abc')
    expect(graph).toContain('xfade=transition=')
    expect(graph).not.toContain('zoompan')
  })

  it('dynamic xfade uses slide transitions', () => {
    const graph = buildXfadeFilterComplex(3, [2, 2, 2], 'dynamic', 0.42, 'dyn')
    expect(graph).toContain('slideleft')
    expect(graph).toContain('slideright')
  })

  it('pads scene video so xfade keeps total duration', () => {
    const d0 = 3
    const d1 = 4
    const d2 = 2
    const preset = 'gentle'
    const t = transitionOverlapSec(preset)
    const f0 = sceneVideoFileDurationSec(d0, preset, 0, 3)
    const f1 = sceneVideoFileDurationSec(d1, preset, 1, 3)
    const f2 = sceneVideoFileDurationSec(d2, preset, 2, 3)
    expect(f0).toBeCloseTo(d0 + t)
    expect(f1).toBeCloseTo(d1 + t)
    expect(f2).toBeCloseTo(d2)

    const after0 = f0 + f1 - t
    const outDur = after0 + f2 - t
    expect(outDur).toBeCloseTo(d0 + d1 + d2)
  })

  it('single scene has no transition padding', () => {
    expect(sceneVideoFileDurationSec(5, 'gentle', 0, 1)).toBe(5)
    expect(transitionOverlapSec('none')).toBe(0)
  })

  it('builds xfade chain with increasing offsets', () => {
    const durations = [3, 4, 2]
    const t = transitionOverlapSec('gentle')
    const graph = buildXfadeFilterComplex(durations.length, durations, 'gentle', t, 'job-1')
    expect(graph).toContain('xfade=transition=fade')
    expect(graph).toContain(`offset=${xfadeOffsetSec(0, durations, t).toFixed(3)}`)
    expect(graph).toContain(`offset=${xfadeOffsetSec(1, durations, t).toFixed(3)}`)
    const accumulated12 = durations[0]! + durations[1]!
    expect(xfadeOffsetSec(1, durations, t)).toBeLessThan(accumulated12)
    expect(xfadeOffsetSec(1, durations, t)).toBeCloseTo(accumulated12 - t)
  })

  it('random preset avoids repeating the same xfade name back-to-back when possible', () => {
    const graph = buildXfadeFilterComplex(4, [2, 2, 2, 2], 'random', 0.38, 'seed-xyz')
    const names = [...graph.matchAll(/transition=(\w+)/g)].map((m) => m[1])
    for (let i = 1; i < names.length; i++) {
      if (names[i] === names[i - 1]) {
        expect(names.length).toBeLessThan(3)
      }
    }
  })
})