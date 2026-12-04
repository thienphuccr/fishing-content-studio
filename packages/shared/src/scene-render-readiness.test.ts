import { describe, expect, it } from 'vitest'
import { renderReadinessMessage, sceneHasRenderAsset } from './scene-render-readiness'

describe('scene-render-readiness', () => {
  const imageScene = {
    sceneOrder: 1,
    duration: 5,
    renderMediaKind: 'IMAGE' as const,
    generatedImageAssetId: 'img1',
    generatedImage: { id: 'img1' },
  }
  const videoScene = {
    sceneOrder: 1,
    duration: 4,
    renderMediaKind: 'VIDEO' as const,
    footageAssetId: 'f1',
    footage: { id: 'f1', durationMs: 3000 },
    generatedImageAssetId: null,
    generatedImage: null,
  }

  it('VIDEO scene does not require image', () => {
    expect(sceneHasRenderAsset(videoScene)).toBe(true)
    expect(renderReadinessMessage([videoScene])).toBeNull()
  })

  it('VIDEO without footage fails readiness message', () => {
    const msg = renderReadinessMessage([{ ...videoScene, footage: null, footageAssetId: null }])
    expect(msg).toMatch(/thiếu clip video/i)
  })

  it('IMAGE without generated image fails', () => {
    expect(
      sceneHasRenderAsset({ ...imageScene, generatedImageAssetId: null, generatedImage: null }),
    ).toBe(false)
  })
})