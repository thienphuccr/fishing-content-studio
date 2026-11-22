import { Button } from '@/components/ui/Button'
import { FieldError, Input, Label } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/format'
import type { Script } from '@/types/api'
import { useEffect, useState } from 'react'

export type MarkPublishedPayload = {
  confirm: true
  publishedAt?: string
  tiktokUrl?: string
}

type ScriptPublishDialogProps = {
  open: boolean
  script: Script
  busy?: boolean
  onClose: () => void
  onSubmit: (payload: MarkPublishedPayload) => Promise<void>
}

export function ScriptPublishDialog({ open, script, busy, onClose, onSubmit }: ScriptPublishDialogProps) {
  const isUpdate = script.status === 'PUBLISHED'
  const [publishedLocal, setPublishedLocal] = useState('')
  const [tiktokUrl, setTiktokUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const defaultIso = script.publishInfo?.publishedAt ?? new Date().toISOString()
    setPublishedLocal(toDateTimeLocal(defaultIso))
    setTiktokUrl(script.publishInfo?.tiktokUrl ?? '')
    setError(null)
  }, [open, script.publishInfo?.publishedAt, script.publishInfo?.tiktokUrl, script.status])

  const handleConfirm = async () => {
    setError(null)
    const trimmedUrl = tiktokUrl.trim()
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setError('Link TikTok phải bắt đầu bằng http:// hoặc https://')
      return
    }
    if (!publishedLocal) {
      setError('Chọn ngày giờ đăng.')
      return
    }
    const publishedAtIso = fromDateTimeLocal(publishedLocal)
    if (!publishedAtIso) {
      setError('Ngày giờ đăng không hợp lệ.')
      return
    }
    try {
      await onSubmit({
        confirm: true,
        publishedAt: publishedAtIso,
        tiktokUrl: trimmedUrl || undefined,
      })
      onClose()
    } catch {
      // parent shows toast
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isUpdate ? 'Cập nhật thông tin đăng TikTok' : 'Đánh dấu đã đăng TikTok'}
    >
      <p className="mb-4 text-sm text-muted">
        {isUpdate
          ? 'Chỉnh ngày giờ hoặc link nếu nhập sai. Không tự động đăng lên TikTok.'
          : 'Xác nhận bạn đã đăng video thủ công lên TikTok. Không gọi API TikTok.'}
      </p>
      <div>
        <Label>Ngày giờ đăng</Label>
        <Input
          type="datetime-local"
          value={publishedLocal}
          onChange={(event) => setPublishedLocal(event.target.value)}
        />
      </div>
      <div className="mt-4">
        <Label>Link video TikTok (tuỳ chọn)</Label>
        <Input
          type="url"
          placeholder="https://www.tiktok.com/@.../video/..."
          value={tiktokUrl}
          onChange={(event) => setTiktokUrl(event.target.value)}
        />
      </div>
      <FieldError message={error ?? undefined} />
      <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          Huỷ
        </Button>
        <Button type="button" onClick={() => void handleConfirm()} disabled={busy}>
          {isUpdate ? 'Lưu thay đổi' : 'Xác nhận đã đăng'}
        </Button>
      </div>
    </Modal>
  )
}