import { STATUS_TONE } from '@/lib/labels'
import { cn } from '@/lib/cn'

const TONE: Record<string, string> = {
  neutral: 'bg-canvas text-muted ring-1 ring-line',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  danger: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  info: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
}

export function StatusBadge({ value, label }: { value: string; label: string }) {
  const tone = STATUS_TONE[value] ?? 'neutral'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        TONE[tone],
      )}
      title={label}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current opacity-90" aria-hidden />
      {label}
    </span>
  )
}