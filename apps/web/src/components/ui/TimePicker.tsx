import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { cn } from '@/lib/cn'
import { Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const HOURS = Array.from({ length: 24 }, (_, index) => index)
const MINUTES = Array.from({ length: 60 }, (_, index) => index)

/** Chuẩn hoá chuỗi HH:mm (24h); null nếu không hợp lệ. */
export function normalizeTime24(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed)
  if (!match) return null
  const hour = Number.parseInt(match[1]!, 10)
  const minute = Number.parseInt(match[2]!, 10)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function formatTimeParts(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function parseTimeParts(value: string) {
  const normalized = normalizeTime24(value)
  if (!normalized) return { hour: 0, minute: 0 }
  const [hourRaw, minuteRaw] = normalized.split(':')
  return {
    hour: Number.parseInt(hourRaw!, 10),
    minute: Number.parseInt(minuteRaw!, 10),
  }
}

function scrollColumnToSelected(list: HTMLDivElement | null, selected: number) {
  if (!list) return
  const row = list.querySelector(`[data-value="${selected}"]`)
  row?.scrollIntoView({ block: 'center' })
}

type TimePickerProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  disabled?: boolean
  className?: string
}

function TimeScrollColumn({
  label,
  items,
  selected,
  onSelect,
  listRef,
}: {
  label: string
  items: number[]
  selected: number
  onSelect: (value: number) => void
  listRef: React.RefObject<HTMLDivElement | null>
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div
        ref={listRef}
        className="max-h-36 overflow-y-auto rounded-md border border-line bg-[#F9F9F9]"
        role="listbox"
        aria-label={label}
      >
        {items.map((item) => {
          const text = String(item).padStart(2, '0')
          const active = item === selected
          return (
            <button
              key={item}
              type="button"
              data-value={item}
              role="option"
              aria-selected={active}
              className={cn(
                'flex h-8 w-full items-center justify-center text-sm tabular-nums transition-colors',
                active
                  ? 'bg-indigo-100 font-semibold text-indigo-800'
                  : 'text-ink hover:bg-white',
              )}
              onClick={() => onSelect(item)}
            >
              {text}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Chọn giờ 24h — nhập HH:mm hoặc popover hai cột cuộn. */
export function TimePicker({ id, value, onChange, onBlur, disabled, className }: TimePickerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const hourListRef = useRef<HTMLDivElement>(null)
  const minuteListRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState(value)
  const [open, setOpen] = useState(false)
  const [panelHour, setPanelHour] = useState(0)
  const [panelMinute, setPanelMinute] = useState(0)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const openPanel = () => {
    if (disabled) return
    const parts = parseTimeParts(draft || value)
    setPanelHour(parts.hour)
    setPanelMinute(parts.minute)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => {
      scrollColumnToSelected(hourListRef.current, panelHour)
      scrollColumnToSelected(minuteListRef.current, panelMinute)
    })
    return () => window.cancelAnimationFrame(frame)
    // Cuộn tới vị trí đang chọn khi mở popover
    // eslint-disable-next-line react-hooks/exhaustive-deps -- panelHour/panelMinute đã set trước setOpen(true)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      const next = formatTimeParts(panelHour, panelMinute)
      setDraft(next)
      onChange(next)
      setOpen(false)
      onBlur?.()
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open, onBlur, onChange, panelHour, panelMinute])

  const commitDraft = () => {
    if (!draft.trim()) {
      onChange('')
      setDraft('')
      return
    }
    const normalized = normalizeTime24(draft)
    if (normalized) {
      onChange(normalized)
      setDraft(normalized)
      return
    }
    setDraft(value)
  }

  const applyPanelAndClose = () => {
    const next = formatTimeParts(panelHour, panelMinute)
    setDraft(next)
    onChange(next)
    setOpen(false)
    onBlur?.()
  }

  const previewPanelInDraft = (hour: number, minute: number) => {
    setPanelHour(hour)
    setPanelMinute(minute)
    setDraft(formatTimeParts(hour, minute))
  }

  return (
    <div ref={rootRef} className={cn('relative min-w-0', className)}>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        placeholder="HH:mm"
        value={draft}
        disabled={disabled}
        maxLength={5}
        aria-label="Giờ (24h, HH:mm)"
        aria-expanded={open}
        className="pr-9 tabular-nums tracking-tight"
        onClick={() => openPanel()}
        onChange={(event) => {
          const next = event.target.value.replace(/[^\d:]/g, '').slice(0, 5)
          setDraft(next)
          const normalized = normalizeTime24(next)
          if (normalized) {
            onChange(normalized)
            const parts = parseTimeParts(normalized)
            setPanelHour(parts.hour)
            setPanelMinute(parts.minute)
          }
        }}
        onBlur={() => {
          if (open) return
          commitDraft()
          onBlur?.()
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label="Chọn giờ"
        className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-slate-100 hover:text-ink disabled:pointer-events-none"
        onClick={() => {
          if (open) applyPanelAndClose()
          else openPanel()
        }}
      >
        <Clock className="h-4 w-4" strokeWidth={2} />
      </button>

      {open ? (
        <div className="absolute top-full right-0 left-0 z-50 mt-1 min-w-[220px] rounded-[10px] border border-line bg-white p-2 shadow-lg">
          <div className="flex gap-2">
            <TimeScrollColumn
              label="Giờ"
              items={HOURS}
              selected={panelHour}
              listRef={hourListRef}
              onSelect={(hour) => previewPanelInDraft(hour, panelMinute)}
            />
            <TimeScrollColumn
              label="Phút"
              items={MINUTES}
              selected={panelMinute}
              listRef={minuteListRef}
              onSelect={(minute) => previewPanelInDraft(panelHour, minute)}
            />
          </div>
          <Button type="button" size="sm" className="mt-2 w-full" onClick={applyPanelAndClose}>
            Xong
          </Button>
        </div>
      ) : null}
    </div>
  )
}