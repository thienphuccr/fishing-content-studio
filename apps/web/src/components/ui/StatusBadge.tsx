import { STATUS_TONE } from '@/lib/labels'
import { cn } from '@/lib/cn'

const TONE: Record<string, string> = {
  neutral: 'bg-canvas text-muted',
  success: 'bg-[#ECFDF3] text-[#16A34A]',
  warning: 'bg-[#FFF8E6] text-[#CA8A04]',
  danger: 'bg-[#FEF2F2] text-[#DC2626]',
  info: 'bg-[#EEF2FF] text-accent',
}

export function StatusBadge({ value, label }: { value: string; label: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold',
        TONE[STATUS_TONE[value] ?? 'neutral'],
      )}
    >
      {label}
    </span>
  )
}
