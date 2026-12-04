import { POST_PLATFORMS, POST_STATUSES } from '@/types/api'
import { z } from 'zod'

export const postFormSchema = z.object({
  title: z.string().min(1, 'Nhập tiêu đề').max(200),
  platform: z.enum(POST_PLATFORMS),
  scriptId: z.string().optional(),
  scheduledAt: z.string().optional(),
  publishedAt: z.string().optional(),
  status: z.enum(POST_STATUSES),
  externalPostId: z.string().max(200).optional(),
  caption: z.string().max(5000).optional(),
  hashtags: z.string().max(2000).optional(),
  postUrl: z.string().max(2048).optional(),
  notes: z.string().max(5000).optional(),
})

export type PostFormValues = z.infer<typeof postFormSchema>
