/**
 * Production Lock V1 — snapshot bất biến trong introduction (không cần migrate).
 */

export type ProductionLockSceneSnapshot = {
  sceneOrder: number
  narration: string
  screenText: string
  visualDescription: string
  imagePromptEn: string
  duration: number
}

export type ProductionLockV1 = {
  version: number
  lockedAt: string
  scriptTitle: string
  primaryEnvironment?: string
  characterLockSummary?: string[]
  scenes: ProductionLockSceneSnapshot[]
}

const LOCK_START = '---PRODUCTION_LOCK_V1---'
const LOCK_END = '---END_PRODUCTION_LOCK_V1---'

export function stripProductionLock(introduction: string): string {
  const start = introduction.indexOf(LOCK_START)
  if (start < 0) return introduction
  const end = introduction.indexOf(LOCK_END)
  if (end < 0) return introduction.slice(0, start).trim()
  return `${introduction.slice(0, start)}${introduction.slice(end + LOCK_END.length)}`.trim()
}

export function embedProductionLock(introduction: string, lock: ProductionLockV1): string {
  const stripped = stripProductionLock(introduction).trim()
  const block = `${LOCK_START}\n${JSON.stringify(lock)}\n${LOCK_END}`
  return stripped ? `${stripped}\n\n${block}` : block
}

export function readProductionLock(introduction: string): ProductionLockV1 | null {
  const start = introduction.indexOf(LOCK_START)
  const end = introduction.indexOf(LOCK_END)
  if (start < 0 || end < 0 || end <= start) return null
  try {
    return JSON.parse(introduction.slice(start + LOCK_START.length, end).trim()) as ProductionLockV1
  } catch {
    return null
  }
}

export function sceneSnapshotFingerprint(scene: ProductionLockSceneSnapshot): string {
  return [
    scene.sceneOrder,
    scene.narration.trim(),
    scene.screenText.trim(),
    scene.visualDescription.trim(),
    scene.imagePromptEn.trim(),
    scene.duration,
  ].join('\x1f')
}

export function detectProductionLockDrift(
  lock: ProductionLockV1,
  scenes: ProductionLockSceneSnapshot[],
): Array<{ sceneOrder: number; field: string }> {
  const drift: Array<{ sceneOrder: number; field: string }> = []
  for (const snap of lock.scenes) {
    const cur = scenes.find((s) => s.sceneOrder === snap.sceneOrder)
    if (!cur) {
      drift.push({ sceneOrder: snap.sceneOrder, field: 'missing_scene' })
      continue
    }
    if (cur.narration.trim() !== snap.narration.trim()) drift.push({ sceneOrder: snap.sceneOrder, field: 'narration' })
    if (cur.screenText.trim() !== snap.screenText.trim()) drift.push({ sceneOrder: snap.sceneOrder, field: 'screenText' })
    if (cur.visualDescription.trim() !== snap.visualDescription.trim()) {
      drift.push({ sceneOrder: snap.sceneOrder, field: 'visualDescription' })
    }
    if (cur.imagePromptEn.trim() !== snap.imagePromptEn.trim()) drift.push({ sceneOrder: snap.sceneOrder, field: 'imagePromptEn' })
  }
  return drift
}