import { describe, expect, it } from 'vitest'
import { validateScenesForScriptRender } from '../src/modules/video-jobs/script-render'

describe('validateScenesForScriptRender — mixed media', () => {
  const imageScene = {
    id: 'a',
    sceneOrder: 1,
    duration: 5,
    renderMediaKind: 'IMAGE' as const,
    generatedImageAssetId: 'img1',
    generatedImage: { id: 'img1' },
  }
  const videoScene = {
    id: 'b',
    sceneOrder: 2,
    duration: 4,
    renderMediaKind: 'VIDEO' as const,
    footageAssetId: 'f1',
    footage: { id: 'f1', storedName: 'source.mp4', durationMs: 3000 },
    generatedImageAssetId: null,
    generatedImage: null,
  }

  it('accepts all-image scripts', () => {
    const r = validateScenesForScriptRender([imageScene, { ...imageScene, id: 'c', sceneOrder: 2 }])
    expect(r.ok).toBe(true)
  })

  it('accepts mixed image + video', () => {
    const r = validateScenesForScriptRender([imageScene, videoScene])
    expect(r.ok).toBe(true)
  })

  it('rejects video scene without footage', () => {
    const r = validateScenesForScriptRender([{ ...videoScene, footage: null, footageAssetId: null }])
    expect(r.ok).toBe(false)
  })

  it('rejects image scene without generated image', () => {
    const r = validateScenesForScriptRender([
      { ...imageScene, generatedImageAssetId: null, generatedImage: null },
    ])
    expect(r.ok).toBe(false)
  })
})