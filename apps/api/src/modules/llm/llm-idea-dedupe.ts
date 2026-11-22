import { normalizeTitleForDedupe } from '@fcs/shared'

function hookKey(hook: string) {
  return normalizeTitleForDedupe(hook)
}

function angleKey(contentAngle: string) {
  const firstLine = contentAngle.trim().split(/\r?\n/)[0] ?? ''
  return normalizeTitleForDedupe(firstLine.slice(0, 240))
}

function titleKey(title: string) {
  return normalizeTitleForDedupe(title)
}

/** Góc quá ngắn/chung — không dùng để loại một mình (tránh false positive). */
const GENERIC_ANGLE_KEYS = new Set([
  'giải thích nguyên nhân',
  'mẹo thực tế',
  'hướng dẫn xử lý',
  'chia sẻ kinh nghiệm',
  'góc nhìn thực tế',
  'mẹo hay',
  'tips câu cá',
])

export function isSpecificContentAngle(contentAngle: string): boolean {
  const key = angleKey(contentAngle)
  if (!key || key.length < 30) return false
  if (GENERIC_ANGLE_KEYS.has(key)) return false
  return true
}

export function isSpecificHook(hook: string): boolean {
  const key = hookKey(hook)
  return key.length >= 16
}

export type IdeaDedupeExisting = {
  title: string
  contentAngle?: string
  hook?: string
}

/**
 * Chống trùng deterministic — ưu tiên giữ khi không chắc.
 * - Trùng cặp title+angle (đã chuẩn hóa): loại.
 * - Trùng angle đủ cụ thể (không phải cụm chung): loại.
 * - Trùng hook đủ dài, khớp chính xác: loại.
 * - Chỉ trùng title hoặc chỉ trùng góc chung: giữ.
 */
export function filterDuplicateIdeaSuggestions<
  T extends { title: string; hook?: string; contentAngle: string },
>(
  rows: T[],
  existing: IdeaDedupeExisting[] = [],
): T[] {
  const existingPairs = new Set<string>()
  const existingAngleKeys = new Set<string>()
  const existingHookKeys = new Set<string>()

  for (const row of existing) {
    const tk = titleKey(row.title)
    const ak = row.contentAngle?.trim() ? angleKey(row.contentAngle) : ''
    if (tk && ak) existingPairs.add(`${tk}\t${ak}`)
    if (row.contentAngle?.trim() && isSpecificContentAngle(row.contentAngle)) {
      existingAngleKeys.add(ak)
    }
    if (row.hook?.trim() && isSpecificHook(row.hook)) {
      const h = hookKey(row.hook)
      if (h) existingHookKeys.add(h)
    }
  }

  const seenPairs = new Set<string>()
  const seenAngleKeys = new Set<string>(existingAngleKeys)
  const seenHookKeys = new Set<string>(existingHookKeys)
  const kept: T[] = []

  for (const row of rows) {
    const tk = titleKey(row.title)
    const ak = angleKey(row.contentAngle)
    const pair = tk && ak ? `${tk}\t${ak}` : ''

    if (pair && (existingPairs.has(pair) || seenPairs.has(pair))) continue

    if (isSpecificContentAngle(row.contentAngle) && ak && seenAngleKeys.has(ak)) continue

    const hk = row.hook?.trim() ? hookKey(row.hook) : ''
    if (hk && isSpecificHook(row.hook!) && seenHookKeys.has(hk)) continue

    if (isSpecificContentAngle(row.contentAngle) && ak) seenAngleKeys.add(ak)
    if (hk && row.hook && isSpecificHook(row.hook)) seenHookKeys.add(hk)
    if (pair) seenPairs.add(pair)

    kept.push(row)
  }

  return kept
}