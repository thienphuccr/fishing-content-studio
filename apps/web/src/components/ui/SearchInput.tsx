import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Input } from './Field'

export function SearchInput({
  value,
  onChange,
  placeholder = 'Tìm kiếm...',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  const [inner, setInner] = useState(value)

  useEffect(() => {
    setInner(value)
  }, [value])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (inner !== value) onChange(inner)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [inner, onChange, value])

  return (
    <div className="relative min-w-0 w-full max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input
        value={inner}
        onChange={(event) => setInner(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pl-9"
      />
    </div>
  )
}
