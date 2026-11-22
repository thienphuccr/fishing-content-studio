import type { ReactNode } from 'react'

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={
        compact
          ? 'flex flex-col items-center justify-center px-4 py-8 text-center'
          : 'flex flex-col items-center justify-center px-6 py-16 text-center'
      }
    >
      {icon ? (
        <div className="mb-3 flex size-10 items-center justify-center rounded-[12px] bg-canvas text-muted">
          {icon}
        </div>
      ) : null}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
