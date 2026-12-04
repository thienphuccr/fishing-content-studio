/** Múi giờ hiển thị mặc định cho Fishing Content Studio. */
export const DISPLAY_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const pad2 = (value: number) => String(value).padStart(2, '0')

function vnDisplayParts(date: Date) {
  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: DISPLAY_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    day: pick('day'),
    month: pick('month'),
    year: pick('year'),
    hour: pick('hour'),
    minute: pick('minute'),
  }
}

/** DD/MM/YYYY — Asia/Ho_Chi_Minh. */
export function formatDateVn(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const { day, month, year } = vnDisplayParts(date)
  if (!day || !month || !year) return null
  return `${day}/${month}/${year}`
}

/** HH:mm (24h) — Asia/Ho_Chi_Minh. */
export function formatTimeVn(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const { hour, minute } = vnDisplayParts(date)
  if (hour === '' || minute === '') return null
  return `${hour}:${minute}`
}

export function formatDate(iso: string): string {
  return formatDateVn(iso) ?? iso
}

export function formatDateTime(iso: string): string {
  return formatDateTimeVn(iso) ?? iso
}

/** DD/MM/YYYY HH:mm — Asia/Ho_Chi_Minh. */
export function formatDateTimeVn(iso: string | null | undefined): string | null {
  const datePart = formatDateVn(iso)
  if (!datePart) return null
  const timePart = formatTimeVn(iso)
  if (!timePart) return null
  return `${datePart} ${timePart}`
}

/** DD/MM/YYYY từ `Date` lịch cục bộ (ô lịch tháng/tuần), không qua ISO UTC. */
export function formatDateFromLocalDate(date: Date): string {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`
}

export function formatNumber(value: number, locale = 'vi-VN'): string {
  return new Intl.NumberFormat(locale).format(value)
}

export function formatPercent(value: number, locale = 'vi-VN'): string {
  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`
}

export function formatVnd(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
}

export function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function formatDurationLabel(seconds: number) {
  const safe = Math.max(0, Math.round(seconds))
  if (safe < 60) return `${safe} giây`
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return rest === 0 ? `${minutes} phút` : `${minutes} phút ${rest} giây`
}

/** API lưu `durationMs`; UI format theo giây. */
export function formatDurationFromMs(durationMs: number) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return '—'
  return formatDurationLabel(durationMs / 1000)
}

export function formatSeconds(value: number): string {
  if (value < 60) return `${value}s`
  const minutes = Math.floor(value / 60)
  const seconds = value % 60
  return seconds === 0 ? `${minutes}p` : `${minutes}p ${seconds}s`
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export function dayKeyFromDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function toDateInput(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  return dayKeyLocal(iso)
}

export function todayInput(): string {
  return dayKeyFromDate(new Date())
}

export function monthLabel(year: number, monthIndex: number, locale = 'vi-VN'): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, monthIndex, 1))
}

export function toDateTimeLocal(iso: string | null | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDateTimeLocal(value: string) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function dayKeyLocal(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return dayKeyFromDate(date)
}
