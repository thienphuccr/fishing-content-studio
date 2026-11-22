import { cn } from '@/lib/cn'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: string
  sortable?: boolean
  className?: string
  render?: (row: T) => ReactNode
}

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  sort,
  order,
  onSort,
  onRowClick,
}: {
  columns: Column<T>[]
  rows: T[]
  sort?: string
  order?: 'asc' | 'desc'
  onSort?: (key: string) => void
  onRowClick?: (row: T) => void
}) {
  return (
    <div className="w-full max-w-full overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="border-b border-[#EEF2F7]">
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn(
                  'px-5 py-3 text-[12px] font-semibold tracking-wide text-[#475569]',
                  column.className,
                )}
              >
                {column.sortable && onSort ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 hover:text-ink"
                    onClick={() => onSort(column.key)}
                  >
                    {column.header}
                    {sort === column.key ? (
                      order === 'asc' ? (
                        <ArrowUp className="h-3 w-3" />
                      ) : (
                        <ArrowDown className="h-3 w-3" />
                      )
                    ) : null}
                  </button>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={cn(
                'border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]',
                onRowClick && 'cursor-pointer',
              )}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <td key={column.key} className={cn('px-5 py-4 align-middle text-ink', column.className)}>
                  {column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
