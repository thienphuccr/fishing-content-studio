import { describe, expect, it } from 'vitest'
import {
  buildGlobalCuesFromSceneTts,
  buildSceneEffectiveDurationSec,
  resolvePostSpeechPadSec,
  speechEndMsFromWords,
} from '../src/modules/video-jobs/script-scene-timing'
import { INTER_SCENE_PAUSE_SEC } from '@fcs/shared'

describe('script scene timing (5.8.18 audio-driven)', () => {
  it('extends scene duration when audio is longer without trimming words', () => {
    const effective = buildSceneEffectiveDurationSec(4, 5200)
    expect(effective).toBeCloseTo(5.2 + INTER_SCENE_PAUSE_SEC, 5)
  })

  it('does not pad to script duration when audio is shorter (4s audio vs 9s script)', () => {
    const words = [{ text: 'Hi', offsetMs: 0, durationMs: 4000 }]
    const effective = buildSceneEffectiveDurationSec(9, 4660, { words, isLastScene: false })
    expect(effective).toBeLessThan(6)
    expect(effective).toBeGreaterThanOrEqual(4.66)
  })

  it('does not cut audio when script duration is shorter (6s audio vs 4s script)', () => {
    const effective = buildSceneEffectiveDurationSec(4, 6000)
    expect(effective).toBeGreaterThanOrEqual(6)
  })

  it('last scene uses end tail instead of inter-scene pause', () => {
    const words = [{ text: 'X', offsetMs: 0, durationMs: 2000 }]
    const mid = buildSceneEffectiveDurationSec(8, 2000, { words, isLastScene: false })
    const last = buildSceneEffectiveDurationSec(8, 2000, { words, isLastScene: true })
    expect(mid).toBeCloseTo(2 + INTER_SCENE_PAUSE_SEC, 5)
    expect(last).toBeCloseTo(2 + INTER_SCENE_PAUSE_SEC, 5)
  })

  it('reduces artificial pad when TTS file already has trailing silence', () => {
    const words = [{ text: 'A', offsetMs: 0, durationMs: 3500 }]
    const partial = resolvePostSpeechPadSec(3700, words, false, INTER_SCENE_PAUSE_SEC, INTER_SCENE_PAUSE_SEC)
    expect(partial).toBeCloseTo(INTER_SCENE_PAUSE_SEC - 0.2, 5)
    const full = resolvePostSpeechPadSec(4000, words, false, INTER_SCENE_PAUSE_SEC, INTER_SCENE_PAUSE_SEC)
    expect(full).toBe(0)
  })

  it('multi-scene plan avoids ~4s dead air per scene', () => {
    const bases = [9, 8, 8, 8, 8]
    const audios = [4660, 3210, 3230, 4160, 4470]
    let total = 0
    for (let i = 0; i < bases.length; i += 1) {
      total += buildSceneEffectiveDurationSec(bases[i]!, audios[i]!, { isLastScene: i === bases.length - 1 })
    }
    expect(total).toBeLessThan(28)
    expect(total).toBeGreaterThan(20)
  })

  it('shifts word-boundary cues onto the global timeline', () => {
    const words = [
      { text: 'Câu', offsetMs: 40, durationMs: 200 },
      { text: 'mực', offsetMs: 260, durationMs: 240 },
    ]
    const cues = buildGlobalCuesFromSceneTts(words, 5000, 900, 7000)
    expect(cues[0]?.startMs).toBeGreaterThanOrEqual(5040)
    expect(cues[cues.length - 1]?.endMs).toBeLessThanOrEqual(7000)
  })

  it('speechEndMsFromWords tracks last word boundary', () => {
    const words = [
      { text: 'a', offsetMs: 0, durationMs: 100 },
      { text: 'b', offsetMs: 120, durationMs: 200 },
    ]
    expect(speechEndMsFromWords(words)).toBe(320)
  })
})