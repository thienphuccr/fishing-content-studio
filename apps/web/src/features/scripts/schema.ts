import { SCRIPT_STATUSES } from '@/types/api'
import { z } from 'zod'

export const scriptFormSchema = z.object({
  title: z.string().min(1, 'Nhập tiêu đề').max(200),
  ideaId: z.string().optional(),
  hook: z.string().max(2000).optional(),
  introduction: z.string().max(5000, 'Mở đầu tối đa 5000 ký tự.').optional(),
  mainContent: z.string().max(10000).optional(),
  conclusion: z.string().max(5000).optional(),
  caption: z.string().max(2000).optional(),
  hashtags: z.string().optional(),
  estimatedDuration: z.number().int().min(0).max(600),
  voiceStyle: z.string().max(50).optional(),
  status: z.enum(SCRIPT_STATUSES),
})

export type ScriptFormValues = z.infer<typeof scriptFormSchema>

export const sceneFormSchema = z.object({
  duration: z.number().int().min(0).max(600),
  narration: z.string().max(5000).optional(),
  visualDescription: z.string().max(2000).optional(),
  screenText: z.string().max(200).optional(),
  transition: z.string().max(50).optional(),
})

export type SceneFormValues = z.infer<typeof sceneFormSchema>
