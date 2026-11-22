import { z } from 'zod'

export const analyticsFormSchema = z.object({
  contentPostId: z.string().min(1, 'Chọn bài đăng'),
  recordedAt: z.string().optional(),
  views: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  shares: z.number().int().min(0),
  saves: z.number().int().min(0),
  clicks: z.number().int().min(0),
  orders: z.number().int().min(0),
  revenue: z.number().int().min(0),
  notes: z.string().max(2000).optional(),
})

export type AnalyticsFormValues = z.infer<typeof analyticsFormSchema>
