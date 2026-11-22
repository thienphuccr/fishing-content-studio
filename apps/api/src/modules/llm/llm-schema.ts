import { z } from 'zod'
import { isContentPillar } from '@fcs/shared'
import {
  MAX_DRAFT_NARRATION_CHARS,
  MAX_DRAFT_SCENES,
  MIN_DRAFT_SCENES,
  TARGET_DRAFT_DURATION_MAX,
  TARGET_DRAFT_DURATION_MIN,
  type LlmDraft,
} from './llm.types'
import { formatSceneVisualDescription, hasStructuredVisual } from './llm-visual'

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
    narration: z.string().trim().min(1, 'Thiếu lời thoại cảnh.').max(220),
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
    hook: z.string().trim().min(1).max(120),
    cta: z.string().trim().min(1).max(160),
    caption: z.string().trim().min(1).max(2000),
    hashtags: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
    sharedVisualContext: sharedVisualSchema,
    scenes: z.array(llmDraftSceneSchema).min(MIN_DRAFT_SCENES).max(MAX_DRAFT_SCENES),
  })
  .superRefine((draft, ctx) => {
    const total = draft.scenes.reduce((sum, scene) => sum + scene.narration.length, 0)
    if (total > MAX_DRAFT_NARRATION_CHARS) {
      ctx.addIssue({
        code: 'custom',
        message: `Tổng lời thoại vượt ${MAX_DRAFT_NARRATION_CHARS} ký tự (nhận ${total}).`,
        path: ['scenes'],
      })
    }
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
    const durationGuess = draft.scenes.reduce((sum, s) => sum + (s.durationSeconds ?? 0), 0)
    if (durationGuess > 0 && (durationGuess < TARGET_DRAFT_DURATION_MIN || durationGuess > TARGET_DRAFT_DURATION_MAX)) {
      ctx.addIssue({
        code: 'custom',
        message: `Tổng durationSeconds nên trong ${TARGET_DRAFT_DURATION_MIN}–${TARGET_DRAFT_DURATION_MAX} giây.`,
        path: ['scenes'],
      })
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

export function parseScriptDraft(raw: unknown): LlmDraft {
  const parsed = llmDraftSchema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new Error(first?.message || 'Bản nháp AI không đúng schema.')
  }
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

export function estimateDraftDurationSeconds(draft: LlmDraft): number {
  const fromScenes = draft.scenes.reduce((sum, s) => sum + (s.durationSeconds ?? 0), 0)
  if (fromScenes >= TARGET_DRAFT_DURATION_MIN && fromScenes <= TARGET_DRAFT_DURATION_MAX) return fromScenes
  const chars = totalNarrationChars(draft)
  const est = Math.round(chars / 13)
  return Math.min(TARGET_DRAFT_DURATION_MAX, Math.max(TARGET_DRAFT_DURATION_MIN, est))
}