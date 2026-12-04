import type { DraftDurationMode, DraftPlan } from '@fcs/shared'
import { applyContentDrivenSceneDurations } from './llm-content-duration'
import { validateCaptionNotNarrationDump, validateDraftNarrationContent } from './llm-content-guards'
import type { DraftAutoFixRecord } from './llm-draft-normalize'
import { postNormalizeAssertDraft, safeNormalizeDraftMetadata } from './llm-draft-normalize'
import { validateDraftAgainstPlan, type ParseScriptDraftOptions, resolveParseContext } from './llm-draft-plan'
import { validateDraftSceneDistinctness } from './llm-draft-scene-quality'
import { validateDraftNarrationDuration } from './llm-narration-duration'
import { validateDraftNarrationQuality } from './llm-narration-quality'
import { validateDraftNarrationVoice } from './llm-narration-voice'
import { validateDraftTechnicalPlausibility } from './llm-technical-plausibility'
import { validateDraftScriptQualityGuard } from './llm-script-quality-guard'
import { validateDraftSeriesGuard, validateDraftTikTokMetadata } from './llm-tiktok-metadata'
import type { LlmDraft } from './llm.types'

export type DraftPipelineStage =
  | 'structural_parse'
  | 'structural_plan'
  | 'safe_normalize'
  | 'post_normalize'
  | 'quality_narration'
  | 'quality_voice'
  | 'quality_content'
  | 'quality_duration'
  | 'quality_scene'
  | 'quality_technical'
  | 'quality_script_guard'
  | 'quality_tiktok'
  | 'quality_caption'

export type DraftFailureClassification = 'AUTO_FIXABLE' | 'NEEDS_REVIEW' | 'INVALID'

export class DraftPipelineError extends Error {
  readonly stage: DraftPipelineStage
  readonly errorCode: string
  readonly classification: DraftFailureClassification

  constructor(
    message: string,
    stage: DraftPipelineStage,
    errorCode: string,
    classification: DraftFailureClassification = 'INVALID',
  ) {
    super(message)
    this.name = 'DraftPipelineError'
    this.stage = stage
    this.errorCode = errorCode
    this.classification = classification
  }
}

export type DraftPipelineResult = {
  draft: LlmDraft
  autoFixes: DraftAutoFixRecord[]
}

function classifyFailure(message: string): DraftFailureClassification {
  if (/sau chuẩn hóa|không rút gọn an toàn/i.test(message)) return 'INVALID'
  return 'INVALID'
}

function runStage(stage: DraftPipelineStage, errorCode: string, fn: () => void) {
  try {
    fn()
  } catch (error) {
    if (error instanceof DraftPipelineError) throw error
    const message = error instanceof Error ? error.message : String(error)
    throw new DraftPipelineError(message, stage, errorCode, classifyFailure(message))
  }
}

export function runDraftPipelineOnDraft(
  draft: LlmDraft,
  plan: DraftPlan,
  durationMode: DraftDurationMode,
): DraftPipelineResult {
  const autoFixes: DraftAutoFixRecord[] = []

  runStage('structural_plan', 'plan_invalid', () => {
    applyContentDrivenSceneDurations(draft)
    validateDraftAgainstPlan(draft, plan, durationMode)
  })

  runStage('safe_normalize', 'normalize_failed', () => {
    autoFixes.push(...safeNormalizeDraftMetadata(draft))
  })

  runStage('post_normalize', 'post_normalize_invalid', () => {
    autoFixes.push(...postNormalizeAssertDraft(draft))
  })

  runStage('quality_narration', 'narration_quality', () => validateDraftNarrationQuality(draft))
  runStage('quality_voice', 'narration_voice', () => validateDraftNarrationVoice(draft))
  runStage('quality_content', 'content_guard', () => validateDraftNarrationContent(draft))
  runStage('quality_duration', 'duration_limit', () => validateDraftNarrationDuration(draft, plan))
  runStage('quality_scene', 'scene_distinct', () => validateDraftSceneDistinctness(draft))
  runStage('quality_technical', 'technical_plausibility', () => validateDraftTechnicalPlausibility(draft))
  runStage('quality_script_guard', 'script_quality_guard', () => validateDraftScriptQualityGuard(draft))
  runStage('quality_tiktok', 'tiktok_metadata', () => {
    validateDraftSeriesGuard(draft)
    validateDraftTikTokMetadata(draft)
  })
  runStage('quality_caption', 'caption_dump', () =>
    validateCaptionNotNarrationDump(draft.caption, draft.scenes),
  )

  return { draft, autoFixes }
}
