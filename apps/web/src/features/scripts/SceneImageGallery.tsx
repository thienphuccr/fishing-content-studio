import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { Modal } from '@/components/ui/Modal'
import type { SceneGeneratedImage } from '@/types/api'
import { Check, Download, Trash2, ZoomIn } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import {
  deleteSceneGeneratedImage,
  fetchGeneratedImageBlob,
  listSceneGeneratedImages,
} from './api'
import { downloadSceneImage } from './scene-image-download'

type Props = {
  scriptId: string
  sceneId: string
  sceneOrder: number
  selectedImageId: string | null
  disabled?: boolean
  onSelect: (imageId: string) => Promise<void>
  onMutated: () => void
}

function Thumb({ imageId, alt, onClick }: { imageId: string; alt: string; onClick: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let blobUrl: string | null = null
    setFailed(false)
    void fetchGeneratedImageBlob(imageId)
      .then((blob) => {
        blobUrl = URL.createObjectURL(blob)
        setUrl(blobUrl)
      })
      .catch(() => setFailed(true))
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [imageId])

  if (failed) {
    return <div className="h-24 w-16 rounded-md border border-line bg-slate-100 text-center text-[10px] text-muted">Lỗi</div>
  }
  if (!url) return <div className="h-24 w-16 animate-pulse rounded-md bg-slate-100" />
  return (
    <button type="button" onClick={onClick} className="group relative block overflow-hidden rounded-md border border-line">
      <img src={url} alt={alt} className="h-24 w-auto max-w-[88px] object-cover" />
      <span className="absolute inset-0 flex items-center justify-center bg-navy/0 opacity-0 transition group-hover:bg-navy/20 group-hover:opacity-100">
        <ZoomIn className="h-5 w-5 text-white drop-shadow" />
      </span>
    </button>
  )
}

export function SceneImageGallery({
  scriptId,
  sceneId,
  sceneOrder,
  selectedImageId,
  disabled,
  onSelect,
  onMutated,
}: Props) {
  const gallery = useQuery({
    queryKey: ['scene-generated-images', scriptId, sceneId],
    queryFn: () => listSceneGeneratedImages(scriptId, sceneId),
  })
  const [zoomId, setZoomId] = useState<string | null>(null)
  const [zoomUrl, setZoomUrl] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<SceneGeneratedImage | null>(null)
  const [busy, setBusy] = useState(false)

  const sorted = useMemo(() => {
    const rows = [...(gallery.data ?? [])]
    rows.sort((a, b) => a.variant - b.variant || a.createdAt.localeCompare(b.createdAt))
    return rows
  }, [gallery.data])

  useEffect(() => {
    if (!zoomId) {
      setZoomUrl(null)
      return
    }
    let blobUrl: string | null = null
    void fetchGeneratedImageBlob(zoomId)
      .then((blob) => {
        blobUrl = URL.createObjectURL(blob)
        setZoomUrl(blobUrl)
      })
      .catch(() => setZoomUrl(null))
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [zoomId])

  const handleDelete = async () => {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await deleteSceneGeneratedImage(scriptId, sceneId, pendingDelete.id)
      await gallery.refetch()
      onMutated()
    } finally {
      setBusy(false)
      setPendingDelete(null)
    }
  }

  if (gallery.isLoading) return <LoadingState label="Đang tải gallery ảnh..." />
  if (!sorted.length) return <p className="text-xs text-muted">Chưa có ảnh đã lưu cho cảnh này.</p>

  return (
    <div className="mt-2 space-y-2">
      <p className="text-xs font-medium text-muted">Ảnh đã lưu ({sorted.length}/5)</p>
      <div className="flex flex-wrap gap-2">
        {sorted.map((image, index) => {
          const isSelected = image.id === selectedImageId
          return (
            <div
              key={image.id}
              className={`rounded-lg p-1 ${isSelected ? 'ring-2 ring-emerald-600 ring-offset-1' : 'ring-1 ring-line'}`}
            >
              <Thumb
                imageId={image.id}
                alt={`Cảnh ${sceneOrder} ảnh ${index + 1}`}
                onClick={() => setZoomId(image.id)}
              />
              {isSelected ? (
                <p className="mt-1 flex items-center justify-center gap-0.5 text-[10px] font-semibold text-emerald-800">
                  <Check className="h-3 w-3" />
                  Đang dùng
                </p>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-0.5 h-7 w-full px-1 text-[10px]"
                  disabled={disabled || busy}
                  onClick={() => void onSelect(image.id)}
                >
                  Chọn
                </Button>
              )}
              <div className="mt-0.5 flex gap-0.5">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 flex-1 px-1"
                  disabled={disabled || busy}
                  title="Tải ảnh"
                  onClick={() => void downloadSceneImage(sceneOrder, image, index)}
                  icon={<Download className="h-3.5 w-3.5" />}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 flex-1 px-1 text-red-700 hover:text-red-800"
                  disabled={disabled || busy || isSelected}
                  title={isSelected ? 'Hãy chọn ảnh khác trước khi xóa' : 'Xóa ảnh'}
                  onClick={() => setPendingDelete(image)}
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                />
              </div>
            </div>
          )
        })}
      </div>

      <Modal open={Boolean(zoomId)} title={`Cảnh ${sceneOrder} — xem ảnh`} onClose={() => setZoomId(null)} wide>
        {zoomUrl ? (
          <img src={zoomUrl} alt="Phóng to" className="mx-auto max-h-[70vh] w-auto max-w-full rounded-md border border-line" />
        ) : (
          <LoadingState label="Đang tải ảnh gốc..." />
        )}
        {zoomId ? (
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="h-4 w-4" />}
              onClick={() => {
                const image = sorted.find((row) => row.id === zoomId)
                const index = sorted.findIndex((row) => row.id === zoomId)
                if (image && index >= 0) void downloadSceneImage(sceneOrder, image, index)
              }}
            >
              Tải ảnh
            </Button>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Xóa ảnh đã lưu?"
        message={`Xóa ảnh v${(pendingDelete?.variant ?? 0) + 1} (${pendingDelete?.provider})? Hành động không hoàn tác.`}
        confirmLabel="Xóa ảnh"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  )
}