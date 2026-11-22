import { cn } from '@/lib/cn'
import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Button } from './Button'

export function Modal({
  open,
  title,
  children,
  onClose,
  wide,
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/30 p-0 sm:items-center sm:p-4">
      <button className="absolute inset-0 cursor-default" aria-label="Đóng" onClick={onClose} />
      <div
        className={cn(
          'relative z-10 max-h-[92svh] w-full overflow-y-auto rounded-t-[20px] bg-white p-6 shadow-[0_12px_32px_rgb(15_23_42/0.10)] sm:rounded-[20px]',
          wide ? 'max-w-3xl' : 'max-w-lg',
        )}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Đóng" icon={<X className="h-4 w-4" />} />
        </div>
        {children}
      </div>
    </div>
  )
}
