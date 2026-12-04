import { LoadingState } from '@/components/ui/LoadingState'
import { fetchScriptTikTokCoverBlob } from '@/features/scripts/api'
import { cn } from '@/lib/cn'
import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'

type Props = {
  scriptId: string
  hasCover: boolean
  cacheKey?: string | null
  alt?: string
  className?: string
}

export function ScriptTikTokCoverPreview({
  scriptId,
  hasCover,
  cacheKey,
  alt = 'Ảnh bìa TikTok',
  className,
}: Props) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let objectUrl: string | null = null
    setBlobUrl(null)
    setFailed(false)
    if (!hasCover) return
    setLoading(true)
    void fetchScriptTikTokCoverBlob(scriptId, cacheKey)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [scriptId, hasCover, cacheKey])

  if (!hasCover) return null
  if (loading) return <LoadingState label="Đang tải ảnh bìa..." />
  if (failed) {
    return (
      <div className="flex items-center gap-1 text-xs text-muted">
        <ImageOff className="h-3.5 w-3.5" />
        Không tải được ảnh bìa
      </div>
    )
  }
  if (!blobUrl) return null

  return (
    <img
      src={blobUrl}
      alt={alt}
      className={cn('h-full w-full max-h-full', className ?? 'object-cover')}
    />
  )
}