import { SCRIPT_BGM_WEIGHT, SCRIPT_FOOTAGE_SOURCE_MIX_WEIGHT } from './script-background-music'

export function buildScriptRenderAmixFilter(input: {
  durationSec: number
  includeBgm: boolean
  includeSourceAudio: boolean
  bgmWeight?: number
  sourceWeight?: number
}) {
  const seconds = Math.max(0.2, input.durationSec).toFixed(3)
  const bgm = input.bgmWeight ?? SCRIPT_BGM_WEIGHT
  const src = input.sourceWeight ?? SCRIPT_FOOTAGE_SOURCE_MIX_WEIGHT
  const parts: string[] = []
  const mixLabels: string[] = []
  let inputIndex = 0

  parts.push(`[${inputIndex}:a]asetpts=PTS-STARTPTS,volume=1[voice]`)
  mixLabels.push('[voice]')
  inputIndex += 1

  if (input.includeBgm) {
    parts.push(
      `[${inputIndex}:a]aloop=loop=-1:size=2e+09,atrim=0:${seconds},asetpts=PTS-STARTPTS,volume=${bgm.toFixed(4)}[bgm]`,
    )
    mixLabels.push('[bgm]')
    inputIndex += 1
  }

  if (input.includeSourceAudio) {
    parts.push(`[${inputIndex}:a]asetpts=PTS-STARTPTS,volume=${src.toFixed(4)}[src]`)
    mixLabels.push('[src]')
    inputIndex += 1
  }

  const mixIn = mixLabels.join('')
  parts.push(`${mixIn}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0[aout]`)
  return parts.join(';')
}