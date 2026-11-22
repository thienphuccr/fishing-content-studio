import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().min(1, 'Nhập email'),
  password: z.string().min(1, 'Nhập mật khẩu'),
})

export type LoginValues = z.infer<typeof loginSchema>
