import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { formatBytes, formatDateTime } from '@/lib/format'
import type { Script } from '@/types/api'
import { Copy, Download, ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { ScriptTikTokCoverPreview } from './ScriptTikTokCoverPreview'
import { downloadScriptTikTokCover } from './api'

type ScriptTikTokCoverDialogProps = {
  open: boolean
  script: Script
  busy?: boolean
  onClose: () => void
  onUpload: (file: File) => Promise<void>
  onDelete: () => Promise<void>
  onCopyAdobePrompt?: () => void | Promise<void>
  copyAdobeBusy?: boolean
}

export function ScriptTikTokCoverDialog({
  open,
  script,
  busy,
  onClose,
  onUpload,
  onDelete,
  onCopyAdobePrompt,
  copyAdobeBusy,
}: ScriptTikTokCoverDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const hasCover = Boolean(script.tiktokCover)
  const cacheKey = script.tiktokCover?.updatedAt

  const pickFile = () => inputRef.current?.click()

  const onFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await onUpload(file)
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title="Ảnh bìa TikTok" wide>
        <p className="mb-4 text-sm text-muted">
          Một ảnh bìa cho kịch bản (dọc 9:16, 1080×1920). Tải PNG/JPG tối đa 8MB — không chèn vào file MP4.
        </p>
        <div className="mx-auto aspect-[9/16] w-full max-w-[220px] overflow-hidden rounded-[12px] border border-line bg-canvas">
          {hasCover ? (
            <ScriptTikTokCoverPreview
              scriptId={script.id}
              hasCover
              cacheKey={cacheKey}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full min-h-[280px] items-center justify-center px-4 text-center text-xs text-muted">
              Chưa có ảnh bìa
            </div>
          )}
        </div>
        {script.tiktokCover ? (
          <p className="mt-3 text-center text-xs text-muted">
            {script.tiktokCover.width}×{script.tiktokCover.height} · {formatBytes(script.tiktokCover.sizeBytes)}
            {script.tiktokCover.updatedAt ? ` · Cập nhật ${formatDateTime(script.tiktokCover.updatedAt)}` : null}
          </p>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(event) => void onFileChange(event)}
        />
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            icon={<ImagePlus className="h-4 w-4" />}
            disabled={busy}
            onClick={pickFile}
          >
            {hasCover ? 'Thay ảnh' : 'Tải ảnh lên'}
          </Button>
          {onCopyAdobePrompt ? (
            <Button
              type="button"
              variant="outline"
              icon={<Copy className="h-4 w-4" />}
              disabled={busy || copyAdobeBusy}
              onClick={() => void onCopyAdobePrompt()}
            >
              {copyAdobeBusy ? 'Đang copy…' : 'Copy prompt Adobe'}
            </Button>
          ) : null}
          {hasCover ? (
            <>
              <Button
                type="button"
                variant="outline"
                icon={<Download className="h-4 w-4" />}
                disabled={busy}
                onClick={() =>
                  void downloadScriptTikTokCover(
                    script.id,
                    `${script.title}-tiktok-cover.png`,
                    script.tiktokCover?.updatedAt,
                  )
                }
              >
                Tải xuống
              </Button>
              <Button
                type="button"
                variant="outline"
                icon={<Trash2 className="h-4 w-4" />}
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Xóa
              </Button>
            </>
          ) : null}
        </div>
        <div className="mt-6 flex justify-end border-t border-line pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        title="Xóa ảnh bìa?"
        message="Ảnh bìa sẽ bị xóa khỏi kịch bản. Thao tác không ảnh hưởng video MP4."
        confirmLabel="Xóa ảnh bìa"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          void (async () => {
            try {
              await onDelete()
              setConfirmDelete(false)
            } catch {
              // toast from parent
            }
          })()
        }}
      />
    </>
  )
}