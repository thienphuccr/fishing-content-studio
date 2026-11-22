import { NotFoundException } from '@nestjs/common'

export async function ownedOrThrow<T>(row: T | null, belongsToUser: (row: T) => boolean): Promise<T> {
  if (!row || !belongsToUser(row)) {
    throw new NotFoundException('Không tìm thấy bản ghi.')
  }
  return row
}

export function asString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

export function asOptionalString(value: unknown) {
  if (value == null) return undefined
  return typeof value === 'string' ? value : undefined
}

export function asInt(value: unknown, fallback: number | null = null) {
  if (value == null || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback
}

export function asNonNegativeInt(value: unknown, fallback = 0) {
  const parsed = asInt(value, fallback) ?? fallback
  if (parsed < 0) {
    throw new Error('Metric values must be non-negative.')
  }
  return parsed
}

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(/[\s,]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

export function asEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T
  }
  return fallback
}

export function asDate(value: unknown) {
  if (value == null || value === '') return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date
}
