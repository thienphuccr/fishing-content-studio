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
    <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1
          className={
            size === 'lg'
              ? 'text-2xl font-semibold tracking-tight text-ink lg:text-[1.75rem]'
              : 'text-xl font-semibold tracking-tight text-ink sm:text-2xl'
          }
        >
          {title}
        </h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
