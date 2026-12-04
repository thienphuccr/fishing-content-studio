import { ConflictException } from '@nestjs/common'
import { Prisma } from '@prisma/client'

export function isPrismaUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

export function rethrowUnique(error: unknown, message: string): never {
  if (isPrismaUniqueViolation(error)) {
    throw new ConflictException(message)
  }
  throw error
}