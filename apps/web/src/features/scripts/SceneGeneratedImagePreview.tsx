import { LoadingState } from '@/components/ui/LoadingState'
import { fetchGeneratedImageBlob } from '@/features/scripts/api'
import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'

type Props = {
  imageId: string | null | undefined
  alt: string
  className?: string
}

export function SceneGeneratedImagePreview({ imageId, alt, className }: Props) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
  let objectUrl: string | null = null
  setBlobUrl(null)
  setFailed(false)
  if (!imageId) return
  setLoading(true)
  void fetchGeneratedImageBlob(imageId)
    .then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      setBlobUrl(objectUrl)
    })
    .catch(() => setFailed(true))
    .finally(() => setLoading(false))
  return () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
  }, [imageId])

  if (!imageId) return null
  if (loading) return <LoadingState label="Đang tải ảnh..." />
  if (failed) {
    return (
      <div className="flex items-center gap-1 text-xs text-muted">
        <ImageOff className="h-3.5 w-3.5" />
        Không tải được ảnh
      </div>
    )
  }
  if (!blobUrl) return null

  return (
    <img
      src={blobUrl}
      alt={alt}
      className={className ?? 'mt-2 h-28 w-auto max-w-full rounded-md border border-line object-contain'}
    />
  )
}