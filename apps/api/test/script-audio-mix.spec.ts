import { describe, expect, it } from 'vitest'
import { buildScriptRenderAmixFilter } from '../src/media/script-audio-mix'
import {
  SCRIPT_BGM_WEIGHT,
  SCRIPT_FOOTAGE_SOURCE_MIX_WEIGHT,
  footageAudioVolumeLinear,
} from '../src/media/script-background-music'

describe('script render audio mix', () => {
  it('builds amix with bgm for full duration', () => {
    const filter = buildScriptRenderAmixFilter({ durationSec: 12.5, includeBgm: true, includeSourceAudio: false })
    expect(filter).toContain(`atrim=0:12.500`)
    expect(filter).toContain(`volume=${SCRIPT_BGM_WEIGHT.toFixed(4)}`)
    expect(filter).toContain('amix=inputs=2')
  })

  it('includes source audio track when enabled', () => {
    const filter = buildScriptRenderAmixFilter({
      durationSec: 3,
      includeBgm: true,
      includeSourceAudio: true,
    })
    expect(filter).toContain(`volume=${SCRIPT_FOOTAGE_SOURCE_MIX_WEIGHT.toFixed(4)}`)
    expect(filter).toContain('amix=inputs=3')
  })

  it('maps footage volume percent to linear gain', () => {
    expect(footageAudioVolumeLinear(20)).toBe(0.2)
    expect(footageAudioVolumeLinear(100)).toBe(1)
    expect(footageAudioVolumeLinear(0)).toBe(0)
  })

  it('can mix voice with source only (no bgm file)', () => {
    const filter = buildScriptRenderAmixFilter({ durationSec: 2, includeBgm: false, includeSourceAudio: true })
    expect(filter).not.toContain('aloop')
    expect(filter).toContain('amix=inputs=2')
  })
})