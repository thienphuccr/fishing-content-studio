import type { User, UserRole } from '@prisma/client'

export type PublicUser = {
  id: string
  email: string
  displayName: string
  role: UserRole
}

export function toPublicUser(user: Pick<User, 'id' | 'email' | 'displayName' | 'role'>): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  }
}
