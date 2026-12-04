export const MIN_SCENE_DURATION_SEC = 1
export const MAX_SCENE_DURATION_SEC = 30
export const MAX_SCRIPT_RENDER_DURATION_SEC = 120
export const SCENE_DURATION_DRIFT_MS_PER_SCENE = 80
export const SCENE_DURATION_DRIFT_BASE_MS = 250

import { sceneUsesVideoForRender } from '@fcs/shared'

export type SceneRenderMediaKind = 'IMAGE' | 'VIDEO'

export type SceneForRender = {
  id: string
  sceneOrder: number
  duration: number
  renderMediaKind?: SceneRenderMediaKind
  footageAssetId?: string | null
  footage?: { id: string; storedName?: string; durationMs?: number } | null
  generatedImageAssetId: string | null
  generatedImage?: { id: string; userId?: string } | null
}

export { sceneUsesVideoForRender }

export function validateScenesForScriptRender(scenes: SceneForRender[]) {
  if (!scenes.length) {
    return { ok: false as const, message: 'Kịch bản chưa có cảnh nào.' }
  }
  const ordered = [...scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)
  for (const scene of ordered) {
    if (sceneUsesVideoForRender(scene)) {
      if (!scene.footageAssetId || !scene.footage?.id) {
        return {
          ok: false as const,
          message: `Cảnh ${scene.sceneOrder} dùng video nhưng chưa có clip MP4 hợp lệ.`,
        }
      }
      if (!scene.footage.durationMs || scene.footage.durationMs < 50) {
        return {
          ok: false as const,
          message: `Cảnh ${scene.sceneOrder}: clip video không đọc được thời lượng.`,
        }
      }
    } else if (!scene.generatedImageAssetId || !scene.generatedImage?.id) {
      return {
        ok: false as const,
        message: `Cảnh ${scene.sceneOrder} chưa có ảnh (generatedImage). Không fallback sang footage.`,
      }
    }
    if (!Number.isFinite(scene.duration) || scene.duration < MIN_SCENE_DURATION_SEC) {
      return {
        ok: false as const,
        message: `Cảnh ${scene.sceneOrder}: duration phải từ ${MIN_SCENE_DURATION_SEC} giây (API lưu theo giây, không phải ms).`,
      }
    }
    if (scene.duration > MAX_SCENE_DURATION_SEC) {
      return {
        ok: false as const,
        message: `Cảnh ${scene.sceneOrder}: duration tối đa ${MAX_SCENE_DURATION_SEC} giây.`,
      }
    }
  }
  const total = ordered.reduce((sum, scene) => sum + scene.duration, 0)
  if (total > MAX_SCRIPT_RENDER_DURATION_SEC) {
    return {
      ok: false as const,
      message: `Tổng thời lượng ${total}s vượt ${MAX_SCRIPT_RENDER_DURATION_SEC}s.`,
    }
  }
  return { ok: true as const, scenes: ordered, expectedDurationMs: total * 1000 }
}

/** Alias cho validateScenesForScriptRender (tương thích chỉ ảnh và mixed). */
export function validateScenesForImageRender(scenes: SceneForRender[]) {
  return validateScenesForScriptRender(
    scenes.map((s) => ({ ...s, renderMediaKind: s.renderMediaKind ?? 'IMAGE' })),
  )
}

export function durationDriftToleranceMs(sceneCount: number, withTts = false) {
  const base = withTts ? 450 : SCENE_DURATION_DRIFT_BASE_MS
  const perScene = withTts ? 160 : SCENE_DURATION_DRIFT_MS_PER_SCENE
  return base + sceneCount * perScene
}