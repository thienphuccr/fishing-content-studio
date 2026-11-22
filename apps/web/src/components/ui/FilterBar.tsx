import type { ReactNode, SelectHTMLAttributes } from 'react'
import { Select } from './Field'

export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-end">
      {children}
    </div>
  )
}

export function FilterSelect({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block min-w-36 shrink-0 lg:w-44">
      {label ? <span className="mb-1 block text-[11px] font-medium text-muted">{label}</span> : null}
      <Select {...props}>{children}</Select>
    </label>
  )
}
