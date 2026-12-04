import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Select } from '@/components/ui/Field'
import { LoadingState } from '@/components/ui/LoadingState'
import { Modal } from '@/components/ui/Modal'
import type { SceneGeneratedImage } from '@/types/api'
import { Check, Download, Images, Trash2, ZoomIn } from 'lucide-react'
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
  /** Controls only — parent supplies footer row layout (e.g. Script Detail). */
  embedInFooter?: boolean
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
  embedInFooter = false,
}: Props) {
  const gallery = useQuery({
    queryKey: ['scene-generated-images', scriptId, sceneId],
    queryFn: () => listSceneGeneratedImages(scriptId, sceneId),
  })
  const [managerOpen, setManagerOpen] = useState(false)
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

  const count = sorted.length
  if (gallery.isLoading) {
    return (
      <p className={embedInFooter ? 'text-[11px] text-muted' : 'mt-1 text-[11px] text-muted'}>
        Đang tải danh sách ảnh…
      </p>
    )
  }
  if (!count) return null

  const controlsClass = embedInFooter
    ? 'flex max-w-full flex-wrap items-center gap-1'
    : 'mt-1.5 flex max-w-full flex-wrap items-center gap-1'

  return (
    <>
      <div className={controlsClass}>
        {count > 1 ? (
          <Select
            className="h-8 min-w-0 max-w-[9.5rem] flex-1 px-2 py-1 text-[11px]"
            value={selectedImageId ?? ''}
            disabled={disabled || busy}
            onChange={(event) => {
              const next = event.target.value
              if (next && next !== selectedImageId) void onSelect(next)
            }}
          >
            {sorted.map((image, index) => (
              <option key={image.id} value={image.id}>
                Ảnh {index + 1}/{count} · {image.provider}
                {image.id === selectedImageId ? ' ✓' : ''}
              </option>
            ))}
          </Select>
        ) : (
          <span className="text-[11px] text-muted">Đã lưu 1/5</span>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 px-2 text-[11px]"
          disabled={disabled || busy}
          icon={<Images className="h-3.5 w-3.5" />}
          onClick={() => setManagerOpen(true)}
        >
          {count > 1 ? `Quản lý (${count})` : 'Xem / tải'}
        </Button>
      </div>

      <Modal
        open={managerOpen}
        title={`Cảnh ${sceneOrder} — ảnh đã lưu (${count}/5)`}
        onClose={() => {
          setManagerOpen(false)
          setZoomId(null)
        }}
        wide
      >
        <p className="mb-3 text-sm text-muted">Chọn ảnh render, phóng to, tải file gốc hoặc xóa ảnh dư.</p>
        <div className="flex flex-wrap gap-3">
          {sorted.map((image, index) => {
            const isSelected = image.id === selectedImageId
            return (
              <div
                key={image.id}
                className={`rounded-lg p-1.5 ${isSelected ? 'ring-2 ring-emerald-600 ring-offset-1' : 'ring-1 ring-line'}`}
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
                    className="mt-1 h-7 w-full px-1 text-[10px]"
                    disabled={disabled || busy}
                    onClick={() => void onSelect(image.id)}
                  >
                    Chọn để render
                  </Button>
                )}
                <div className="mt-1 flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 flex-1 px-1 text-[10px]"
                    disabled={disabled || busy}
                    onClick={() => void downloadSceneImage(sceneOrder, image, index)}
                    icon={<Download className="h-3 w-3" />}
                  >
                    Tải
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-red-700"
                    disabled={disabled || busy || isSelected}
                    title={isSelected ? 'Chọn ảnh khác trước khi xóa' : 'Xóa'}
                    onClick={() => setPendingDelete(image)}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  />
                </div>
              </div>
            )
          })}
        </div>

        {zoomId ? (
          <div className="mt-6 border-t border-line pt-4">
            {zoomUrl ? (
              <img
                src={zoomUrl}
                alt="Phóng to"
                className="mx-auto max-h-[55vh] w-auto max-w-full rounded-md border border-line"
              />
            ) : (
              <LoadingState label="Đang tải ảnh gốc…" />
            )}
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setZoomId(null)}>
                Đóng xem
              </Button>
              <Button
                variant="primary"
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
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Xóa ảnh đã lưu?"
        message={`Xóa ảnh ${pendingDelete ? sorted.findIndex((r) => r.id === pendingDelete.id) + 1 : ''} (${pendingDelete?.provider})? Không hoàn tác.`}
        confirmLabel="Xóa ảnh"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
      />
    </>
  )
}