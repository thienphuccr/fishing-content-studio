export function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function addMonths(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1)
}

export function addDays(date: Date, count: number) {
  const next = new Date(date)
  next.setDate(date.getDate() + count)
  return next
}

export function startOfWeek(date: Date) {
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), diff)
}

export function monthGrid(current: Date) {
  const start = startOfWeek(startOfMonth(current))
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

export function isoDayStart(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy.toISOString()
}

export function isoDayEnd(date: Date) {
  const copy = new Date(date)
  copy.setHours(23, 59, 59, 999)
  return copy.toISOString()
}

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function weekdayLabels() {
  return ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
}
