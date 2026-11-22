import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'
import type { ReactNode } from 'react'

const ICON: Record<string, string> = {
  amber: 'bg-amber-100 text-amber-700',
  indigo: 'bg-indigo-100 text-indigo-700',
  green: 'bg-emerald-100 text-success',
  orange: 'bg-orange-100 text-orange-700',
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'indigo',
  size = 'md',
  format = formatNumber,
}: {
  label: string
  value: number
  hint?: string
  icon: ReactNode
  tone?: keyof typeof ICON
  size?: 'md' | 'lg'
  format?: (value: number) => string
}) {
  const large = size === 'lg'

  return (
    <div className="ui-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted">{label}</p>
          <p
            className={cn(
              'mt-2 font-semibold tracking-tight text-ink',
              large ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {format(value)}
          </p>
          {hint ? <p className="mt-2 text-xs text-muted">{hint}</p> : null}
        </div>
        <div
          className={cn(
            'flex shrink-0 items-center justify-center rounded-[12px]',
            large ? 'size-12' : 'size-11',
            ICON[tone],
          )}
        >
          {icon}
        </div>
      </div>
    </div>
  )
}