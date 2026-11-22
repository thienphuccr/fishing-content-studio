import { cn } from '@/lib/cn'
import { Button } from './Button'

export function Pagination({
  page,
  totalPages,
  total,
  limit = 10,
  onPage,
}: {
  page: number
  totalPages: number
  total: number
  limit?: number
  onPage: (page: number) => void
}) {
  const last = Math.max(totalPages, 1)
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)
  const pages = visiblePages(page, last)

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted">
        Hiển thị {from}–{to} trên {total} bản ghi
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Trước
        </Button>
        {pages.map((item, index) =>
          item === 'gap' ? (
            <span key={`gap-${index}`} className="px-1 text-sm text-muted">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPage(item)}
              className={cn(
                'flex size-8 items-center justify-center rounded-[10px] text-sm font-medium',
                item === page
                  ? 'bg-indigo-100 font-semibold text-indigo-800 ring-1 ring-indigo-200'
                  : 'text-muted hover:bg-slate-100',
              )}
            >
              {item}
            </button>
          ),
        )}
        <Button variant="outline" size="sm" disabled={page >= last} onClick={() => onPage(page + 1)}>
          Sau
        </Button>
      </div>
    </div>
  )
}

function visiblePages(page: number, last: number): Array<number | 'gap'> {
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1)
  const targets = [1, last, page - 1, page, page + 1].filter((value) => value >= 1 && value <= last)
  const unique = [...new Set(targets)].sort((a, b) => a - b)
  const result: Array<number | 'gap'> = []
  for (const value of unique) {
    const prev = result[result.length - 1]
    if (typeof prev === 'number' && value - prev > 1) result.push('gap')
    result.push(value)
  }
  return result
}
