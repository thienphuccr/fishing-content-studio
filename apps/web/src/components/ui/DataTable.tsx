import { cn } from '@/lib/cn'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: string
  sortable?: boolean
  className?: string
  /** Nhóm header tầng trên (colspan các cột cùng group.id liên tiếp). */
  group?: { id: string; label: string }
  render?: (row: T) => ReactNode
}

type HeaderSegment =
  | { type: 'single'; column: Column<unknown>; index: number }
  | { type: 'group'; id: string; label: string; columns: Column<unknown>[]; start: number }

function buildHeaderSegments(columns: Column<unknown>[]): HeaderSegment[] {
  const segments: HeaderSegment[] = []
  let index = 0
  while (index < columns.length) {
    const column = columns[index]
    if (!column.group) {
      segments.push({ type: 'single', column, index })
      index += 1
      continue
    }
    const start = index
    const grouped: Column<unknown>[] = []
    while (index < columns.length && columns[index].group?.id === column.group.id) {
      grouped.push(columns[index])
      index += 1
    }
    segments.push({
      type: 'group',
      id: column.group.id,
      label: column.group.label,
      columns: grouped,
      start,
    })
  }
  return segments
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
  const hasGroups = columns.some((column) => column.group)
  const segments = hasGroups ? buildHeaderSegments(columns as Column<unknown>[]) : null

  const renderSortableHeader = (column: Column<T>) =>
    column.sortable && onSort ? (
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
    )

  return (
    <div className="w-full max-w-full overflow-x-auto">
      <table className="w-full min-w-[880px] text-left text-sm">
        <thead>
          {segments ? (
            <>
              <tr className="border-b border-line bg-canvas/60">
                {segments.map((segment) =>
                  segment.type === 'single' ? (
                    <th
                      key={segment.column.key}
                      rowSpan={2}
                      className={cn(
                        'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted align-bottom',
                        segment.column.className,
                      )}
                    >
                      {renderSortableHeader(segment.column as Column<T>)}
                    </th>
                  ) : (
                    <th
                      key={segment.id}
                      colSpan={segment.columns.length}
                      className="border-b border-line px-4 py-2 text-center text-xs font-semibold uppercase tracking-wide text-muted"
                    >
                      {segment.label}
                    </th>
                  ),
                )}
              </tr>
              <tr className="border-b border-line bg-canvas/60">
                {segments.flatMap((segment) =>
                  segment.type === 'group'
                    ? segment.columns.map((column) => (
                        <th
                          key={column.key}
                          className={cn(
                            'px-3 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted',
                            column.className,
                          )}
                        >
                          {renderSortableHeader(column as Column<T>)}
                        </th>
                      ))
                    : [],
                )}
              </tr>
            </>
          ) : (
            <tr className="border-b border-line bg-canvas/60">
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted',
                    column.className,
                  )}
                >
                  {renderSortableHeader(column)}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={cn(
                'border-b border-line last:border-0 hover:bg-canvas/80',
                onRowClick && 'cursor-pointer',
              )}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <td key={column.key} className={cn('px-4 py-3.5 align-middle text-sm text-ink', column.className)}>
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
