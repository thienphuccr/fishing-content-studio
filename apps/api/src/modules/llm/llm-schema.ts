import { z } from 'zod'
import {
  DEFAULT_TARGET_DURATION_SEC,
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
  type DraftPlan,
  resolveDraftPlan,
} from '@fcs/shared'
import { formatDraftSchemaZodError, SCRIPT_HOOK_METADATA_MAX_CHARS } from './llm-draft-validation'
import { isContentPillar } from '@fcs/shared'
import {
  MAX_DRAFT_SCENES,
  MIN_DRAFT_SCENES,
  TARGET_DRAFT_DURATION_MAX,
  TARGET_DRAFT_DURATION_MIN,
  type LlmDraft,
} from './llm.types'
import { validateDraftNarrationDuration } from './llm-narration-duration'
import { tryReconcileSceneDurations } from './llm-narration-reconcile'
import { validateDraftNarrationQuality } from './llm-narration-quality'
import { validateDraftSeriesGuard, validateDraftTikTokMetadata } from './llm-tiktok-metadata'
import { formatSceneVisualDescription, hasStructuredVisual } from './llm-visual'

const MIN_TIKTOK_HASHTAGS = 3
const MAX_TIKTOK_HASHTAGS = 5

const structuredVisualSchema = z.object({
  subject: z.string().trim().min(4),
  action: z.string().trim().min(4),
  location: z.string().trim().min(4),
  timeLighting: z.string().trim().min(4),
  camera: z.string().trim().min(4),
  equipment: z.string().trim().min(2),
  avoid: z.string().trim().min(4),
})

const llmDraftSceneInSchema = z
  .object({
    narration: z.string().trim().min(1, 'Thiếu lời thoại cảnh.').max(120),
    screenText: z.string().trim().max(200).optional().default(''),
    durationSeconds: z.number().int().min(1).max(15).optional(),
    visualDescription: z.string().trim().max(2000).optional(),
    sceneVisual: structuredVisualSchema.optional(),
  })
  .superRefine((scene, ctx) => {
    const visual = scene.visualDescription?.trim() || ''
    if (!visual && !scene.sceneVisual) {
      ctx.addIssue({ code: 'custom', message: 'Thiếu mô tả hình (visualDescription hoặc sceneVisual).' })
      return
    }
    if (visual && !hasStructuredVisual(visual) && visual.length < 40) {
      ctx.addIssue({
        code: 'custom',
        message: 'visualDescription quá ngắn — cần đủ Subject/Action/Location hoặc sceneVisual.',
      })
    }
  })

const llmDraftSceneSchema = llmDraftSceneInSchema.transform((scene) => {
  const visualDescription = scene.visualDescription?.trim()
    ? scene.visualDescription.trim()
    : formatSceneVisualDescription(scene.sceneVisual!)
  return {
    narration: scene.narration,
    screenText: scene.screenText ?? '',
    durationSeconds: scene.durationSeconds,
    visualDescription,
  }
})

const sharedVisualSchema = z
  .object({
    setting: z.string().trim().min(4),
    timeLighting: z.string().trim().min(4),
    mainSubject: z.string().trim().min(4),
    equipment: z.string().trim().min(2),
    imageStyle: z.string().trim().min(4),
    consistencyNotes: z.string().trim().min(4),
  })
  .optional()

export const llmDraftSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    hook: z.string().trim().min(1).max(SCRIPT_HOOK_METADATA_MAX_CHARS),
    cta: z.string().trim().min(1).max(160),
    caption: z.string().trim().min(1).max(2000),
    hashtags: z.array(z.string().trim().min(1).max(40)).min(MIN_TIKTOK_HASHTAGS).max(MAX_TIKTOK_HASHTAGS),
    sharedVisualContext: sharedVisualSchema,
    scenes: z.array(llmDraftSceneSchema).min(MIN_DRAFT_SCENES).max(MAX_DRAFT_SCENES),
  })
  .superRefine((draft, ctx) => {
    const narrations = draft.scenes.map((s) => s.narration.trim().toLowerCase())
    const dup = narrations.find((n, i) => narrations.indexOf(n) !== i)
    if (dup) {
      ctx.addIssue({ code: 'custom', message: 'Lời thoại bị lặp giữa các cảnh.', path: ['scenes'] })
    }
    for (const scene of draft.scenes) {
      if (!hasStructuredVisual(scene.visualDescription)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Mỗi cảnh cần mô tả có Subject/Action/Location.',
          path: ['scenes'],
        })
        break
      }
    }
  })

export const ideaSuggestionSchema = z.object({
  title: z.string().trim().min(3).max(120),
  hook: z.string().trim().min(3).max(160),
  contentAngle: z.string().trim().min(3).max(500),
  targetAudience: z.string().trim().min(2).max(200),
  appealReason: z.string().trim().min(3).max(500),
  pillar: z
    .string()
    .refine((v) => isContentPillar(v), 'pillar không hợp lệ'),
  suggestedCategory: z.string().trim().min(2).max(40),
})

export const ideaSuggestionsSchema = z.object({
  suggestions: z.array(ideaSuggestionSchema).min(1).max(12),
})

function validateDraftAgainstPlan(draft: LlmDraft, plan: DraftPlan) {
  const maxAllowed = Math.min(plan.maxScenes, plan.sceneMax)
  if (draft.scenes.length < plan.sceneMin || draft.scenes.length > maxAllowed) {
    throw new Error(
      `Số cảnh (${draft.scenes.length}) phải trong ${plan.sceneMin}–${maxAllowed} cho mục tiêu ${plan.targetDurationSec}s.`,
    )
  }
  const total = totalNarrationChars(draft)
  if (total > plan.maxNarrationChars) {
    throw new Error(
      `Tổng lời thoại vượt ${plan.maxNarrationChars} ký tự cho ${plan.targetDurationSec}s (nhận ${total}).`,
    )
  }
  const durationGuess = draft.scenes.reduce((sum, s) => sum + (s.durationSeconds ?? 0), 0)
  if (durationGuess > 0) {
    const slackLow = 5
    const slackHigh = 12
    if (durationGuess < plan.targetDurationSec - slackLow || durationGuess > plan.targetDurationSec + slackHigh) {
      throw new Error(
        `Tổng durationSeconds (${durationGuess}s) không khớp mục tiêu ~${plan.targetDurationSec}s (±${slackLow}/${slackHigh}).`,
      )
    }
  }
}

export function parseScriptDraft(raw: unknown, plan?: DraftPlan): LlmDraft {
  const parsed = llmDraftSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(formatDraftSchemaZodError(parsed.error))
  }
  const ctx = plan ?? resolveDraftPlan({ targetDurationSec: DEFAULT_TARGET_DURATION_SEC })
  validateDraftAgainstPlan(parsed.data, ctx)
  validateDraftNarrationQuality(parsed.data)
  tryReconcileSceneDurations(parsed.data, ctx)
  validateDraftNarrationDuration(parsed.data, ctx)
  validateDraftSeriesGuard(parsed.data)
  validateDraftTikTokMetadata(parsed.data)
  return parsed.data
}

export function parseIdeaSuggestions(raw: unknown) {
  const data = Array.isArray(raw) ? { suggestions: raw } : raw
  const parsed = ideaSuggestionsSchema.safeParse(data)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new Error(first?.message || 'Gợi ý ý tưởng không đúng schema.')
  }
  return parsed.data.suggestions
}

export function totalNarrationChars(draft: { scenes: { narration: string }[] }) {
  return draft.scenes.reduce((sum, scene) => sum + scene.narration.length, 0)
}

/** Ước lượng thô cho estimatedDuration — không thay thế độ dài TTS thật lúc render. */
export function estimateDraftDurationSeconds(draft: LlmDraft, targetDurationSec?: number): number {
  const fromScenes = draft.scenes.reduce((sum, s) => sum + (s.durationSeconds ?? 0), 0)
  if (fromScenes >= TARGET_DRAFT_DURATION_MIN && fromScenes <= TARGET_DRAFT_DURATION_MAX) {
    return fromScenes
  }
  const chars = totalNarrationChars(draft)
  const est = Math.round(chars / VIETNAMESE_NARRATION_CHARS_PER_SEC)
  const cap = targetDurationSec ?? TARGET_DRAFT_DURATION_MAX
  return Math.min(TARGET_DRAFT_DURATION_MAX, Math.max(TARGET_DRAFT_DURATION_MIN, Math.min(est, cap)))
}