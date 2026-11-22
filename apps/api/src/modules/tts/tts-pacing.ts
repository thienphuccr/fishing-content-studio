import { hasNarration } from './tts.types'

export function ttsEdgeScenePaceMs() {
  const raw = Number(process.env.TTS_EDGE_SCENE_PACE_MS)
  if (Number.isFinite(raw) && raw >= 0) return Math.min(raw, 60_000)
  return 2000
}

export function isEdgeTtsProvider(provider = process.env.TTS_PROVIDER?.trim().toLowerCase()) {
  return provider === 'edge'
}

export function shouldPaceAfterSceneTts(
  scenes: { narration: string }[],
  sceneIndex: number,
  provider = process.env.TTS_PROVIDER,
) {
  if (!isEdgeTtsProvider(provider)) return false
  if (ttsEdgeScenePaceMs() <= 0) return false
  for (let j = sceneIndex + 1; j < scenes.length; j += 1) {
    if (hasNarration(scenes[j].narration)) return true
  }
  return false
}

export async function paceEdgeAfterSceneTts(
  scenes: { narration: string }[],
  sceneIndex: number,
  sleep: (ms: number) => Promise<void> = defaultSleep,
  provider = process.env.TTS_PROVIDER,
) {
  if (!shouldPaceAfterSceneTts(scenes, sceneIndex, provider)) return
  await sleep(ttsEdgeScenePaceMs())
}

function defaultSleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}