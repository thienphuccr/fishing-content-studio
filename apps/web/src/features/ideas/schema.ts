import { CONTENT_GOALS, CONTENT_PILLARS } from '@/lib/content-pillars'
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
  contentPillar: z.union([z.enum(CONTENT_PILLARS), z.literal('')]).optional(),
  labEpisode: z.string().max(4).optional(),
  contentGoal: z.union([z.enum(CONTENT_GOALS), z.literal('')]).optional(),
  targetAudience: z.string().max(200).optional(),
  contentAngle: z.string().max(500).optional(),
  priority: z.enum(IDEA_PRIORITIES),
  status: z.enum(IDEA_STATUSES),
  source: z.enum(IDEA_SOURCES),
  notes: z.string().max(5000).optional(),
})

export type IdeaFormValues = z.infer<typeof ideaFormSchema>

export const ideaQuickFormSchema = z.object({
  title: z.string().min(1, 'Nhập tiêu đề').max(200),
})

export type IdeaQuickFormValues = z.infer<typeof ideaQuickFormSchema>
