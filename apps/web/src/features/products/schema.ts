import { PRODUCT_CATEGORIES, PRODUCT_STATUSES } from '@/types/api'
import { z } from 'zod'

export const productFormSchema = z.object({
  name: z.string().min(1, 'Nhập tên sản phẩm').max(200),
  brand: z.string().max(120).optional(),
  category: z.enum(PRODUCT_CATEGORIES),
  description: z.string().max(5000).optional(),
  price: z.string().optional(),
  currency: z.string().max(8).optional(),
  productUrl: z.string().max(500).optional(),
  affiliateUrl: z.string().max(500).optional(),
  imageUrl: z.string().max(500).optional(),
  status: z.enum(PRODUCT_STATUSES),
  notes: z.string().max(5000).optional(),
})

export type ProductFormValues = z.infer<typeof productFormSchema>
