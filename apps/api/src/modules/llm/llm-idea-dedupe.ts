import { normalizeTitleForDedupe } from '@fcs/shared'

function hookKey(hook: string) {
  return normalizeTitleForDedupe(hook)
}

/** Loại gợi ý trùng tiêu đề/hook so với DB và trong cùng batch parse. */
export function filterDuplicateIdeaSuggestions<T extends { title: string; hook?: string }>(
  rows: T[],
  existingTitles: string[],
  existingHooks: string[] = [],
): T[] {
  const blockedTitles = new Set(existingTitles.map(normalizeTitleForDedupe))
  const blockedHooks = new Set(existingHooks.map(hookKey).filter(Boolean))
  const seenTitles = new Set<string>()
  const seenHooks = new Set<string>()
  const kept: T[] = []

  for (const row of rows) {
    const titleKey = normalizeTitleForDedupe(row.title)
    if (!titleKey || blockedTitles.has(titleKey) || seenTitles.has(titleKey)) continue

    const hk = row.hook?.trim() ? hookKey(row.hook) : ''
    if (hk && (blockedHooks.has(hk) || seenHooks.has(hk))) continue

    seenTitles.add(titleKey)
    if (hk) seenHooks.add(hk)
    kept.push(row)
  }

  return kept
}