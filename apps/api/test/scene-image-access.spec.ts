import { ConflictException, ForbiddenException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import {
  assertCanDeleteSceneImage,
  assertCanSelectImageForScene,
  assertImageBelongsToScene,
} from '../src/modules/image-generation/scene-image-access'

describe('scene image access (gallery B)', () => {
  const scene = { id: 'scene-a', scriptId: 'script-1', generatedImageAssetId: 'img-1' as string | null }

  it('rejects image from another scene', () => {
    expect(() =>
      assertImageBelongsToScene({ id: 'img-x', scriptId: 'script-1', sceneId: 'scene-b' } as never, scene),
    ).toThrow(ForbiddenException)
  })

  it('allows legacy image only for scene that selected it', () => {
    expect(() =>
      assertImageBelongsToScene({ id: 'img-1', scriptId: 'script-1', sceneId: null } as never, {
        ...scene,
        generatedImageAssetId: 'img-1',
      }),
    ).not.toThrow()
  })

  it('blocks delete when image is selected', () => {
    expect(() =>
      assertCanDeleteSceneImage({ id: 'img-1' } as never, { ...scene, generatedImageAssetId: 'img-1' }, 0),
    ).toThrow(ConflictException)
  })

  it('blocks select image from another scene', () => {
    expect(() =>
      assertCanSelectImageForScene({ id: 'img-2', sceneId: 'scene-b' } as never, { id: 'scene-a', generatedImageAssetId: null }),
    ).toThrow(ForbiddenException)
  })
})