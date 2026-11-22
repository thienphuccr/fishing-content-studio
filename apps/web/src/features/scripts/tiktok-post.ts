export function formatTikTokPostCopy(caption: string, hashtags: string[]): string {
  const cap = caption.trim()
  const tags = hashtags
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
    .join(' ')
  if (!cap && !tags) return ''
  if (!cap) return tags
  if (!tags) return cap
  return `${cap}\n\n${tags}`
}