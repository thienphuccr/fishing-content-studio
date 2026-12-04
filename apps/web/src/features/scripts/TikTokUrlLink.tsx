import { ExternalLink } from 'lucide-react'

export function isValidTiktokHttpUrl(url: string | null | undefined): url is string {
  const trimmed = (url ?? '').trim()
  return trimmed.length > 0 && /^https?:\/\//i.test(trimmed)
}

export function TikTokUrlLink({ url }: { url: string | null | undefined }) {
  if (!isValidTiktokHttpUrl(url)) return null
  return (
    <a
      href={url.trim()}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs text-indigo-700 hover:text-indigo-800 hover:underline"
      onClick={(event) => event.stopPropagation()}
    >
      TikTok
      <ExternalLink className="h-3 w-3" />
    </a>
  )
}