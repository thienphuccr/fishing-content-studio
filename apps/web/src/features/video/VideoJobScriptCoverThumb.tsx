import { fetchScriptTikTokCoverBlob, fetchScriptTikTokCoverMeta } from '@/features/scripts/api'
import { cn } from '@/lib/cn'
import { useQuery } from '@tanstack/react-query'
import { ImageIcon, ImageOff, X } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'

type Props = {
  scriptId?: string | null
  className?: string
}

export function VideoJobScriptCoverThumb({ scriptId, className }: Props) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [imageFailed, setImageFailed] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  const metaQuery = useQuery({
    queryKey: ['script-tiktok-cover-meta', scriptId],
    queryFn: () => fetchScriptTikTokCoverMeta(scriptId!),
    enabled: Boolean(scriptId),
    staleTime: 120_000,
  })

  const cover = metaQuery.data
  const hasCover = Boolean(cover)

  useEffect(() => {
    let objectUrl: string | null = null
    setBlobUrl(null)
    setImageFailed(false)
    if (!scriptId || !hasCover || !cover) return
    void fetchScriptTikTokCoverBlob(scriptId, cover.updatedAt)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
      })
      .catch(() => setImageFailed(true))
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [scriptId, hasCover, cover])

  const shell = cn(
    'flex h-[85px] w-12 shrink-0 items-center justify-center overflow-hidden rounded-[7px] border bg-slate-50',
    className,
  )

  const stopRow = (event: MouseEvent) => {
    event.stopPropagation()
  }

  if (!scriptId) {
    return (
      <div
        className={cn(shell, 'border-dashed border-slate-200 text-slate-400')}
        title="Video không gắn kịch bản"
        aria-hidden
      >
        <ImageIcon className="h-4 w-4" strokeWidth={1.75} />
      </div>
    )
  }

  if (metaQuery.isLoading) {
    return (
      <div className={cn(shell, 'border-slate-200')}>
        <div className="h-full w-full animate-pulse bg-slate-200/80" />
      </div>
    )
  }

  if (!hasCover || imageFailed) {
    return (
      <div
        className={cn(shell, 'border-dashed border-slate-200 text-slate-400')}
        title={imageFailed ? 'Không tải được ảnh bìa' : 'Chưa có ảnh bìa TikTok'}
        onClick={stopRow}
      >
        {imageFailed ? (
          <ImageOff className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <ImageIcon className="h-4 w-4" strokeWidth={1.75} />
        )}
      </div>
    )
  }

  if (!blobUrl) {
    return (
      <div className={cn(shell, 'border-slate-200')}>
        <div className="h-full w-full animate-pulse bg-slate-200/80" />
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        className={cn(
          shell,
          'border-slate-200 p-0 transition hover:border-indigo-300 hover:ring-2 hover:ring-indigo-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50',
        )}
        title="Xem ảnh bìa TikTok"
        aria-label="Xem ảnh bìa TikTok"
        onClick={(event) => {
          stopRow(event)
          setPreviewOpen(true)
        }}
      >
        <img src={blobUrl} alt="Ảnh bìa TikTok" className="h-full w-full object-cover" />
      </button>
      {previewOpen ? <CoverPreviewOverlay blobUrl={blobUrl} onClose={() => setPreviewOpen(false)} /> : null}
    </>
  )
}

function CoverPreviewOverlay({ blobUrl, onClose }: { blobUrl: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal
      aria-label="Ảnh bìa TikTok phóng to"
      onClick={onClose}
    >
      <button
        type="button"
        className="absolute right-3 top-3 rounded-md bg-white/90 p-1.5 text-slate-700 shadow hover:bg-white"
        aria-label="Đóng"
        onClick={onClose}
      >
        <X className="h-4 w-4" />
      </button>
      <img
        src={blobUrl}
        alt="Ảnh bìa TikTok"
        className="max-h-[min(85vh,720px)] w-auto max-w-[min(90vw,405px)] rounded-lg border border-white/20 object-contain shadow-lg"
        onClick={(event) => event.stopPropagation()}
      />
    </div>
  )
}