import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  paceEdgeAfterSceneTts,
  shouldPaceAfterSceneTts,
  ttsEdgeScenePaceMs,
} from '../src/modules/tts/tts-pacing'

describe('Edge TTS scene pacing (5.8.1)', () => {
  const previousProvider = process.env.TTS_PROVIDER
  const previousPace = process.env.TTS_EDGE_SCENE_PACE_MS

  afterEach(() => {
    if (previousProvider === undefined) delete process.env.TTS_PROVIDER
    else process.env.TTS_PROVIDER = previousProvider
    if (previousPace === undefined) delete process.env.TTS_EDGE_SCENE_PACE_MS
    else process.env.TTS_EDGE_SCENE_PACE_MS = previousPace
  })

  it('defaults pace to 2000ms for edge', () => {
    process.env.TTS_PROVIDER = 'edge'
    delete process.env.TTS_EDGE_SCENE_PACE_MS
    expect(ttsEdgeScenePaceMs()).toBe(2000)
  })

  it('does not pace for azure', () => {
    process.env.TTS_PROVIDER = 'azure'
    const scenes = [{ narration: 'Một' }, { narration: 'Hai' }]
    expect(shouldPaceAfterSceneTts(scenes, 0, 'azure')).toBe(false)
  })

  it('paces between narrated scenes, not before first or after last', async () => {
    process.env.TTS_PROVIDER = 'edge'
    process.env.TTS_EDGE_SCENE_PACE_MS = '1500'
    const scenes = [
      { narration: 'Cảnh 1' },
      { narration: '' },
      { narration: 'Cảnh 3' },
      { narration: 'Cảnh 4' },
    ]
    const sleep = vi.fn(async () => undefined)

    await paceEdgeAfterSceneTts(scenes, 0, sleep, 'edge')
    expect(sleep).toHaveBeenCalledWith(1500)

    sleep.mockClear()
    await paceEdgeAfterSceneTts(scenes, 2, sleep, 'edge')
    expect(sleep).toHaveBeenCalledWith(1500)

    sleep.mockClear()
    await paceEdgeAfterSceneTts(scenes, 3, sleep, 'edge')
    expect(sleep).not.toHaveBeenCalled()
  })
})