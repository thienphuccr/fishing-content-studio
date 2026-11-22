import {
  estimateSceneDurationSecondsFromNarration,
  type DraftDurationMode,
} from '@fcs/shared'
import type { LlmDraft } from './llm.types'

export function applyContentDrivenSceneDurations(draft: LlmDraft): void {
  for (const scene of draft.scenes) {
    scene.durationSeconds = estimateSceneDurationSecondsFromNarration(scene.narration)
  }
}

export type ScriptDraftParseContext = {
  durationMode: DraftDurationMode
}