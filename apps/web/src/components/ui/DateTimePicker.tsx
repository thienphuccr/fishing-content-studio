import { Input } from '@/components/ui/Field'
import { TimePicker } from '@/components/ui/TimePicker'
import { cn } from '@/lib/cn'

type DateTimePickerProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  disabled?: boolean
  className?: string
}

function splitDateTimeLocal(value: string) {
  if (!value) return { date: '', time: '' }
  const [date, timePart] = value.split('T')
  return { date: date ?? '', time: (timePart ?? '').slice(0, 5) }
}

function joinDateTimeLocal(date: string, time: string) {
  if (!date) return ''
  return `${date}T${time || '00:00'}`
}

/** Giá trị giống `datetime-local` (YYYY-MM-DDTHH:mm); hiển thị tách ngày + giờ 24h. */
export function DateTimePicker({ id, value, onChange, onBlur, disabled, className }: DateTimePickerProps) {
  const { date, time } = splitDateTimeLocal(value)
  return (
    <div className={cn('grid grid-cols-1 gap-2 sm:grid-cols-2', className)}>
      <Input
        id={id ? `${id}-date` : undefined}
        type="date"
        value={date}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(event) => onChange(joinDateTimeLocal(event.target.value, time))}
        aria-label="Ngày"
        className="tabular-nums"
      />
      <TimePicker
        id={id ? `${id}-time` : undefined}
        value={time}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(next) => onChange(joinDateTimeLocal(date, next))}
      />
    </div>
  )
}