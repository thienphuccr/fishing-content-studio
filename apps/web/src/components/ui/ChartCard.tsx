import { cn } from '@/lib/cn'
import type { ReactNode } from 'react'

export function ChartCard({
  title,
  description,
  children,
  compact,
  action,
  className,
}: {
  title: string
  description?: string
  children: ReactNode
  compact?: boolean
  action?: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgb(15_23_42/0.05)]',
        className,
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className={compact ? 'max-h-56 overflow-auto' : undefined}>{children}</div>
    </section>
  )
}
