import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
  size = 'md',
}: {
  title: string
  description?: string
  actions?: ReactNode
  size?: 'md' | 'lg'
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1
          className={
            size === 'lg'
              ? 'text-[1.75rem] font-semibold tracking-tight text-ink lg:text-[2rem]'
              : 'text-2xl font-semibold tracking-tight text-ink'
          }
        >
          {title}
        </h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
