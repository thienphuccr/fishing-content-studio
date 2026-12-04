import { z } from 'zod'

const nullableIntMetric = z.union([z.null(), z.number().int().min(0)])

export const analyticsFormSchema = z.object({
  contentPostId: z.string().min(1, 'Chọn bài đăng'),
  recordedAt: z.string().optional(),
  views: nullableIntMetric,
  likes: nullableIntMetric,
  comments: nullableIntMetric,
  shares: nullableIntMetric,
  saves: nullableIntMetric,
  clicks: nullableIntMetric,
  orders: nullableIntMetric,
  revenue: nullableIntMetric,
  notes: z.string().max(2000).optional(),
})

export type AnalyticsFormValues = z.infer<typeof analyticsFormSchema>