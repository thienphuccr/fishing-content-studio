export function compactParams(params: object) {
  const out: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') continue
    if (typeof value === 'string' || typeof value === 'number') out[key] = value
  }
  return out
}

export function emptyToNull(value: string | undefined | null) {
  if (value == null || value === '') return null
  return value
}

export function splitHashtags(value: string) {
  return value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}
