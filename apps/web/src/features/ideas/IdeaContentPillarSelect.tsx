import { cn } from '@/lib/cn'
import { CONTENT_PILLAR_LABELS, isContentPillar } from '@/lib/content-pillars'
import { ChevronDown } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useIdeaPillarCounts } from './hooks'
import { type IdeaPillarCounts, sortContentPillarsByIdeaCount } from './pillar-select-sort'

/** Khớp `Select` trong `@/components/ui/Field`. */
const triggerClass =
  'h-10 w-full rounded-[10px] border border-line bg-white px-3 text-sm text-ink outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-canvas disabled:cursor-not-allowed'

type Props = {
  id?: string
  value?: string
  onChange?: (value: string) => void
  onBlur?: () => void
  name?: string
  disabled?: boolean
  emptyLabel?: string
}

export function IdeaContentPillarSelect({
  id,
  value,
  onChange,
  onBlur,
  name,
  disabled,
  emptyLabel = '— Chưa gán —',
}: Props) {
  const countsQuery = useIdeaPillarCounts()
  const sorted = useMemo(
    () => sortContentPillarsByIdeaCount(countsQuery.data?.counts ?? {}),
    [countsQuery.data?.counts],
  )
  const counts: IdeaPillarCounts = countsQuery.data?.counts ?? {}
  const selected = value && isContentPillar(value) ? value : null
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const [menuRect, setMenuRect] = useState<DOMRect | null>(null)

  const close = () => {
    setOpen(false)
    onBlur?.()
  }

  const pick = (next: string) => {
    onChange?.(next)
    setOpen(false)
    onBlur?.()
  }

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const update = () => setMenuRect(triggerRef.current?.getBoundingClientRect() ?? null)
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      close()
    }
    const timer = window.setTimeout(() => document.addEventListener('click', onDocClick), 0)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('click', onDocClick)
    }
  }, [open])

  const menu =
    open && menuRect
      ? createPortal(
          <ul
            ref={menuRef}
            role="listbox"
            className="max-h-60 overflow-auto rounded-[10px] border border-line bg-white py-1 shadow-md"
            style={{
              position: 'fixed',
              top: menuRect.bottom + 4,
              left: menuRect.left,
              width: menuRect.width,
              zIndex: 200,
            }}
          >
            <li role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={!value}
                className="flex w-full px-3 py-2 text-left text-sm text-muted hover:bg-canvas"
                onClick={() => pick('')}
              >
                {emptyLabel}
              </button>
            </li>
            {sorted.map((pillar) => (
              <li key={pillar} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={value === pillar}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-canvas"
                  onClick={() => pick(pillar)}
                >
                  <span className="min-w-0 truncate text-ink">{CONTENT_PILLAR_LABELS[pillar]}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">{counts[pillar] ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )
      : null

  return (
    <div ref={rootRef} className="relative">
      {name ? <input type="hidden" name={name} value={value ?? ''} readOnly tabIndex={-1} aria-hidden /> : null}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(triggerClass, 'relative flex w-full items-center pr-9 text-left')}
        onClick={(event) => {
          event.stopPropagation()
          if (disabled) return
          setOpen((was) => !was)
        }}
      >
        <span className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-1">
          {selected ? (
            <>
              <span className="truncate">{CONTENT_PILLAR_LABELS[selected]}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{counts[selected] ?? 0}</span>
            </>
          ) : (
            <span className="truncate text-muted">{emptyLabel}</span>
          )}
        </span>
        <ChevronDown
          className={cn(
            'pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-muted transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  )
}