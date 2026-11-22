import {
  IDEA_CATEGORIES,
  IDEA_PRIORITIES,
  IDEA_SOURCES,
  IDEA_STATUSES,
} from '@/types/api'
import { z } from 'zod'

export const ideaFormSchema = z.object({
  title: z.string().min(1, 'Nhập tiêu đề').max(200),
  description: z.string().max(5000).optional(),
  category: z.enum(IDEA_CATEGORIES),
  targetAudience: z.string().max(200).optional(),
  contentAngle: z.string().max(500).optional(),
  priority: z.enum(IDEA_PRIORITIES),
  status: z.enum(IDEA_STATUSES),
  source: z.enum(IDEA_SOURCES),
  notes: z.string().max(5000).optional(),
})

export type IdeaFormValues = z.infer<typeof ideaFormSchema>
