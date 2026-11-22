import { z } from 'zod'
import { MAX_DRAFT_NARRATION_CHARS } from './llm.types'

export const llmDraftSceneSchema = z.object({
  narration: z.string().trim().min(1, 'Thiếu lời thoại cảnh.').max(220),
  visualDescription: z.string().trim().min(1, 'Thiếu mô tả hình ảnh.').max(2000),
  screenText: z.string().trim().max(200).optional().default(''),
})

export const llmDraftSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    hook: z.string().trim().min(1).max(120),
    cta: z.string().trim().min(1).max(160),
    caption: z.string().trim().min(1).max(2000),
    hashtags: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
    scenes: z.array(llmDraftSceneSchema).min(3, 'Cần 3–5 cảnh.').max(5, 'Cần 3–5 cảnh.'),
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
  })

export function parseScriptDraft(raw: unknown) {
  const parsed = llmDraftSchema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new Error(first?.message || 'Bản nháp AI không đúng schema.')
  }
  return parsed.data
}

export function totalNarrationChars(draft: { scenes: { narration: string }[] }) {
  return draft.scenes.reduce((sum, scene) => sum + scene.narration.length, 0)
}
