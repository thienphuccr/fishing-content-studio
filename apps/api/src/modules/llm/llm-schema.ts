import { z } from 'zod'
import {
  absoluteMaxDraftTimelineSec,
  clampDuration,
  DEFAULT_TARGET_DURATION_SEC,
  estimateDraftTimelineSeconds,
  sceneCountBounds,
  type DraftDurationMode,
  type DraftPlan,
  resolveDraftPlan,
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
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
import { applyContentDrivenSceneDurations } from './llm-content-duration'
import { validateDraftSceneDistinctness } from './llm-draft-scene-quality'
import { validateDraftTechnicalPlausibility } from './llm-technical-plausibility'
import { validateDraftNarrationDuration } from './llm-narration-duration'
import { validateDraftNarrationQuality } from './llm-narration-quality'
import { validateDraftNarrationVoice } from './llm-narration-voice'
import {
  validateCaptionNotNarrationDump,
  validateDraftNarrationContent,
} from './llm-content-guards'
import { validateDraftSeriesGuard, validateDraftTikTokMetadata } from './llm-tiktok-metadata'
import {
  formatSceneVisualDescription,
  hasStructuredVisual,
  resolveSceneVisualFields,
  type PartialSceneVisualFields,
} from './llm-visual'
import { assertImagePromptEn, IMAGE_PROMPT_EN_MIN } from './llm-image-prompt-en'

const MIN_TIKTOK_HASHTAGS = 3
const MAX_TIKTOK_HASHTAGS = 5

const sceneVisualTextIn = z
  .union([z.string(), z.undefined(), z.null()])
  .transform((v) => (typeof v === 'string' ? v.trim() : ''))

/** Gemini hay bỏ sót key — validate độ dài sau `resolveSceneVisualFields`. */
const structuredVisualInSchema = z.object({
  subject: sceneVisualTextIn.optional(),
  action: sceneVisualTextIn.optional(),
  location: sceneVisualTextIn.optional(),
  timeLighting: sceneVisualTextIn.optional(),
  camera: sceneVisualTextIn.optional(),
  equipment: sceneVisualTextIn.optional(),
  avoid: sceneVisualTextIn.optional(),
})

const llmDraftSceneInSchema = z
  .object({
    narration: z.string().trim().min(1, 'Thiếu lời thoại cảnh.').max(360),
    screenText: z.string().trim().max(200).optional().default(''),
    durationSeconds: z.number().int().min(1).max(30).optional(),
    visualDescription: z.string().trim().max(2000).optional(),
    imagePromptEn: sceneVisualTextIn.optional(),
    sceneVisual: structuredVisualInSchema.optional(),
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

type LlmDraftGeminiIn = {
  title: string
  hook: string
  cta: string
  caption: string
  hashtags: string[]
  sharedVisualContext?: z.infer<typeof sharedVisualSchema>
  scenes: Array<z.infer<typeof llmDraftSceneInSchema>>
}

function materializeDraftScenes(draft: LlmDraftGeminiIn): LlmDraft {
  const scenes = draft.scenes.map((scene, index) => {
    const visualRaw = scene.visualDescription?.trim()
    const imagePromptEn = scene.imagePromptEn?.trim() ?? ''
    if (visualRaw) {
      return {
        narration: scene.narration,
        screenText: scene.screenText ?? '',
        durationSeconds: scene.durationSeconds,
        visualDescription: visualRaw,
        imagePromptEn,
      }
    }
    if (scene.sceneVisual) {
      const resolved = resolveSceneVisualFields(
        scene.sceneVisual as PartialSceneVisualFields,
        draft.sharedVisualContext,
      )
      if (!resolved.ok) {
        throw new Error(`Cảnh ${index + 1} sceneVisual.${resolved.field}: ${resolved.message}`)
      }
      return {
        narration: scene.narration,
        screenText: scene.screenText ?? '',
        durationSeconds: scene.durationSeconds,
        visualDescription: formatSceneVisualDescription(resolved.fields),
        imagePromptEn,
      }
    }
    throw new Error(`Cảnh ${index + 1}: thiếu visualDescription hoặc sceneVisual.`)
  })
  return {
    title: draft.title,
    hook: draft.hook,
    cta: draft.cta,
    caption: draft.caption,
    hashtags: draft.hashtags,
    sharedVisualContext: draft.sharedVisualContext,
    scenes,
  }
}

const llmDraftGeminiSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    hook: z.string().trim().min(1).max(SCRIPT_HOOK_METADATA_MAX_CHARS),
    cta: z.string().trim().min(1).max(160),
    caption: z.string().trim().min(1).max(2000),
    hashtags: z.array(z.string().trim().min(1).max(40)).min(MIN_TIKTOK_HASHTAGS).max(MAX_TIKTOK_HASHTAGS),
    sharedVisualContext: sharedVisualSchema,
    scenes: z.array(llmDraftSceneInSchema).min(MIN_DRAFT_SCENES).max(MAX_DRAFT_SCENES),
  })
  .superRefine((draft, ctx) => {
    const narrations = draft.scenes.map((s) => s.narration.trim().toLowerCase())
    const dup = narrations.find((n, i) => narrations.indexOf(n) !== i)
    if (dup) {
      ctx.addIssue({ code: 'custom', message: 'Lời thoại bị lặp giữa các cảnh.', path: ['scenes'] })
    }
    const enPrompts = draft.scenes.map((s) => s.imagePromptEn?.trim() ?? '')
    const hasAnyEn = enPrompts.some((p) => p.length > 0)
    const hasAllEn = enPrompts.every((p) => p.length >= IMAGE_PROMPT_EN_MIN)
    if (hasAnyEn && !hasAllEn) {
      ctx.addIssue({
        code: 'custom',
        message: `Mỗi cảnh cần imagePromptEn tiếng Anh (≥${IMAGE_PROMPT_EN_MIN} ký tự).`,
        path: ['scenes'],
      })
    }
    if (hasAllEn) {
      for (let i = 0; i < draft.scenes.length; i += 1) {
        try {
          assertImagePromptEn(enPrompts[i]!, `Cảnh ${i + 1}`)
        } catch (error) {
          ctx.addIssue({
            code: 'custom',
            message: error instanceof Error ? error.message : 'imagePromptEn không hợp lệ.',
            path: ['scenes', i, 'imagePromptEn'],
          })
        }
      }
      const dupEn = enPrompts.find((p, i) => enPrompts.indexOf(p) !== i)
      if (dupEn) {
        ctx.addIssue({ code: 'custom', message: 'imagePromptEn bị lặp giữa các cảnh.', path: ['scenes'] })
      }
    }
  })

export const llmDraftSchema = llmDraftGeminiSchema
  .transform((draft) => materializeDraftScenes(draft))
  .superRefine((draft, ctx) => {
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

export type ParseScriptDraftOptions = {
  plan: DraftPlan
  durationMode?: DraftDurationMode
}

function resolveParseContext(planOrOptions?: DraftPlan | ParseScriptDraftOptions) {
  if (planOrOptions && 'plan' in planOrOptions) {
    return {
      plan: planOrOptions.plan,
      durationMode: planOrOptions.durationMode ?? ('manual' satisfies DraftDurationMode),
    }
  }
  const plan = planOrOptions ?? resolveDraftPlan({ targetDurationSec: DEFAULT_TARGET_DURATION_SEC })
  return { plan, durationMode: 'manual' as DraftDurationMode }
}

function validateDraftAgainstPlan(draft: LlmDraft, plan: DraftPlan, durationMode: DraftDurationMode) {
  const timeline = estimateDraftTimelineSeconds(draft.scenes)
  if (timeline > absoluteMaxDraftTimelineSec()) {
    throw new Error(
      `Tổng thời lượng ước tính ~${timeline.toFixed(1)}s vượt giới hạn render ${absoluteMaxDraftTimelineSec()}s.`,
    )
  }

  if (durationMode === 'auto') {
    if (draft.scenes.length < MIN_DRAFT_SCENES || draft.scenes.length > MAX_DRAFT_SCENES) {
      throw new Error(`Số cảnh (${draft.scenes.length}) phải trong ${MIN_DRAFT_SCENES}–${MAX_DRAFT_SCENES}.`)
    }
    return
  }

  const boundsTarget = clampDuration(plan.targetDurationSec)
  const { min, max } = sceneCountBounds(boundsTarget)
  const maxAllowed = Math.min(plan.maxScenes, max)
  if (draft.scenes.length < min || draft.scenes.length > maxAllowed) {
    throw new Error(
      `Số cảnh (${draft.scenes.length}) phải trong ${min}–${maxAllowed} (gợi ý cho ~${boundsTarget}s).`,
    )
  }
}

export function parseScriptDraft(raw: unknown, planOrOptions?: DraftPlan | ParseScriptDraftOptions): LlmDraft {
  const parsed = llmDraftSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(formatDraftSchemaZodError(parsed.error))
  }
  const { plan, durationMode } = resolveParseContext(planOrOptions)
  applyContentDrivenSceneDurations(parsed.data)
  validateDraftAgainstPlan(parsed.data, plan, durationMode)
  validateDraftNarrationQuality(parsed.data)
  validateDraftNarrationVoice(parsed.data)
  validateDraftNarrationContent(parsed.data)
  validateDraftNarrationDuration(parsed.data, plan)
  validateDraftSceneDistinctness(parsed.data)
  validateDraftTechnicalPlausibility(parsed.data)
  validateDraftSeriesGuard(parsed.data)
  validateDraftTikTokMetadata(parsed.data)
  validateCaptionNotNarrationDump(parsed.data.caption, parsed.data.scenes)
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
  const timeline = Math.round(estimateDraftTimelineSeconds(draft.scenes))
  if (timeline >= TARGET_DRAFT_DURATION_MIN && timeline <= TARGET_DRAFT_DURATION_MAX) {
    return timeline
  }
  const cap = targetDurationSec ?? TARGET_DRAFT_DURATION_MAX
  return Math.min(TARGET_DRAFT_DURATION_MAX, Math.max(TARGET_DRAFT_DURATION_MIN, Math.min(timeline, cap)))
}