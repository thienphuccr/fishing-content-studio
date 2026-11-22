import { describe, expect, it } from 'vitest'
import { buildGlobalCuesFromSceneTts, buildSceneEffectiveDurationSec } from '../src/modules/video-jobs/script-scene-timing'

describe('script scene timing (5.3)', () => {
  it('extends scene duration when audio is longer without trimming words', () => {
    const effective = buildSceneEffectiveDurationSec(2, 2800)
    expect(effective).toBe(2.8)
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
})