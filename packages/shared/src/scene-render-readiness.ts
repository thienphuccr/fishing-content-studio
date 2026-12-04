export type SceneRenderReadinessInput = {
  sceneOrder: number
  duration: number
  renderMediaKind?: 'IMAGE' | 'VIDEO'
  generatedImageAssetId?: string | null
  generatedImage?: { id: string } | null
  footageAssetId?: string | null
  footage?: { id: string; durationMs?: number } | null
}

export function sceneUsesVideoForRender(scene: Pick<SceneRenderReadinessInput, 'renderMediaKind'>): boolean {
  return scene.renderMediaKind === 'VIDEO'
}

export function sceneHasRenderAsset(scene: SceneRenderReadinessInput): boolean {
  if (sceneUsesVideoForRender(scene)) {
    return Boolean(scene.footageAssetId && scene.footage?.id && (scene.footage.durationMs ?? 0) >= 50)
  }
  return Boolean(scene.generatedImageAssetId && scene.generatedImage?.id)
}

export function scenesMissingRenderAssets(scenes: SceneRenderReadinessInput[]): SceneRenderReadinessInput[] {
  return scenes.filter((scene) => !sceneHasRenderAsset(scene))
}

export function renderReadinessMessage(scenes: SceneRenderReadinessInput[]): string | null {
  const missing = scenesMissingRenderAssets(scenes)
  if (!missing.length) return null
  const parts = missing.map((scene) => {
    if (sceneUsesVideoForRender(scene)) {
      return `${scene.sceneOrder} (thiếu MP4)`
    }
    return String(scene.sceneOrder)
  })
  const allVideo = missing.every(sceneUsesVideoForRender)
  const allImage = missing.every((s) => !sceneUsesVideoForRender(s))
  if (allVideo) return `Thiếu clip video ở cảnh: ${parts.join(', ')}.`
  if (allImage) return `Thiếu ảnh ở cảnh: ${parts.join(', ')}.`
  return `Thiếu tài nguyên render ở cảnh: ${parts.join(', ')}.`
}