import { createParamDecorator, ExecutionContext } from '@nestjs/common'
import type { UserRole } from '@prisma/client'

export type AuthPayload = { userId: string; email: string; role: UserRole }

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthPayload => {
  const request = ctx.switchToHttp().getRequest<{ user: AuthPayload }>()
  return request.user
})
