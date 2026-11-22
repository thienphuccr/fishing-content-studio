import type { FormEventHandler, ReactNode } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'

export function FormDialog({
  open,
  title,
  children,
  submitLabel = 'Lưu',
  submittingLabel = 'Đang lưu...',
  submitting,
  submitDisabled,
  wide,
  onClose,
  onSubmit,
}: {
  open: boolean
  title: string
  children: ReactNode
  submitLabel?: string
  submittingLabel?: string
  submitting?: boolean
  submitDisabled?: boolean
  wide?: boolean
  onClose: () => void
  onSubmit: FormEventHandler<HTMLFormElement>
}) {
  return (
    <Modal open={open} title={title} onClose={onClose} wide={wide}>
      <form onSubmit={onSubmit} className="space-y-4">
        {children}
        <div className="flex justify-end gap-2 border-t border-[#F1F5F9] pt-4">
          <Button variant="outline" type="button" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={submitting || submitDisabled}>
            {submitting ? submittingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
