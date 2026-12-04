import { formatNumber } from '@/lib/format'
import { useState } from 'react'

const COLORS = ['#4778F5', '#111936', '#16A34A', '#D97706', '#7C3AED', '#0284C7', '#DC2626']

export function BarChart({
  items,
}: {
  items: { label: string; value: number }[]
}) {
  const max = Math.max(...items.map((item) => item.value), 1)
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">Chưa có dữ liệu</p>
  }
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="truncate text-muted">{item.label}</span>
            <span className="font-medium text-ink">{item.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max((item.value / max) * 100, item.value > 0 ? 4 : 0)}%`,
                background: COLORS[index % COLORS.length],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function LineChart({
  items,
  valueKey = 'value',
  showAxes = false,
  showTooltip = false,
  wide = false,
}: {
  items: Array<Record<string, string | number>>
  valueKey?: string
  showAxes?: boolean
  showTooltip?: boolean
  wide?: boolean
}) {
  const [hover, setHover] = useState<number | null>(null)

  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">Chưa có dữ liệu</p>
  }

  const values = items.map((item) => {
    const raw = item[valueKey]
    if (raw === null || raw === undefined || raw === '') return null
    return Number(raw)
  })
  const defined = values.filter((v): v is number => v !== null && Number.isFinite(v))
  const max = Math.max(...defined, 1)
  const width = wide ? 1120 : 640
  const height = showAxes ? 240 : 180
  const padL = showAxes ? (wide ? 40 : 44) : 16
  const padR = showAxes ? (wide ? 8 : 12) : 16
  const padT = showAxes ? (wide ? 12 : 16) : 16
  const padB = showAxes ? (wide ? 32 : 36) : 16
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const coords = values.map((value, index) => {
    const x = padL + (index * innerW) / Math.max(values.length - 1, 1)
    if (value === null) return { x, y: null, value: null as number | null }
    const y = padT + innerH - (value / max) * innerH
    return { x, y, value }
  })
  const lineSegments: string[] = []
  let segment: string[] = []
  for (const point of coords) {
    if (point.y === null) {
      if (segment.length > 0) {
        lineSegments.push(segment.join(' '))
        segment = []
      }
      continue
    }
    segment.push(`${point.x},${point.y}`)
  }
  if (segment.length > 0) lineSegments.push(segment.join(' '))
  const ticks = [...new Set([0, Math.round(max / 2), max])]
  const xLabelEvery = Math.max(1, Math.ceil(items.length / 7))

  return (
    <div className="relative w-full min-w-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio={wide ? 'none' : 'xMidYMid meet'}
        className={showAxes ? 'block h-[220px] w-full' : 'block h-44 w-full'}
        onMouseLeave={() => setHover(null)}
        onMouseMove={
          showTooltip
            ? (event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                const x = ((event.clientX - rect.left) / rect.width) * width
                let nearest = 0
                let best = Infinity
                coords.forEach((point, index) => {
                  const distance = Math.abs(point.x - x)
                  if (distance < best) {
                    best = distance
                    nearest = index
                  }
                })
                setHover(nearest)
              }
            : undefined
        }
      >
        {showAxes
          ? ticks.map((tick) => {
              const y = padT + innerH - (tick / max) * innerH
              return (
                <g key={tick}>
                  <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fill="#64748B" fontSize="11">
                    {formatNumber(tick)}
                  </text>
                </g>
              )
            })
          : null}
        {lineSegments.map((segment, index) => (
          <polyline
            key={`line-${index}`}
            fill="none"
            stroke="#4778F5"
            strokeWidth="2.5"
            points={segment}
          />
        ))}
        {coords.map((point, index) =>
          point.y === null ? null : (
            <circle
              key={items[index]?.date ? String(items[index].date) : index}
              cx={point.x}
              cy={point.y}
              r={hover === index ? 5 : 3.5}
              fill="#4778F5"
            />
          ),
        )}
        {showAxes
          ? items.map((item, index) => {
              if (index % xLabelEvery !== 0 && index !== items.length - 1) return null
              const label = formatChartDay(item.date)
              return (
                <text
                  key={`x-${label}-${index}`}
                  x={coords[index].x}
                  y={height - 10}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="11"
                >
                  {label}
                </text>
              )
            })
          : null}
      </svg>
      {showTooltip && hover !== null ? (
        <div className="pointer-events-none absolute top-2 right-2 rounded-[10px] border border-line bg-white px-3 py-1.5 text-xs shadow-[0_4px_12px_rgb(15_23_42/0.08)]">
          <p className="font-medium text-ink">{formatChartDay(items[hover]?.date)}</p>
          <p className="text-muted">
            {values[hover] === null
              ? 'Chưa có dữ liệu'
              : `${formatNumber(values[hover] ?? 0)} lượt xem`}
          </p>
        </div>
      ) : null}
    </div>
  )
}

export function ColumnChart({
  items,
  valueLabel = '',
}: {
  items: { label: string; value: number }[]
  valueLabel?: string
}) {
  const [hover, setHover] = useState<number | null>(null)

  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">Chưa có dữ liệu</p>
  }

  const max = Math.max(...items.map((item) => item.value), 1)
  const width = 640
  const height = 240
  const padL = 44
  const padR = 12
  const padT = 16
  const padB = 52
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const slot = innerW / items.length
  const barW = Math.min(48, slot * 0.55)
  const ticks = [...new Set([0, Math.round(max / 2), max])]

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[220px] w-full"
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((tick) => {
          const y = padT + innerH - (tick / max) * innerH
          return (
            <g key={tick}>
              <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#64748B" fontSize="11">
                {formatNumber(tick)}
              </text>
            </g>
          )
        })}
        {items.map((item, index) => {
          const x = padL + slot * index + (slot - barW) / 2
          const barH = (item.value / max) * innerH
          const y = padT + innerH - barH
          const active = hover === index
          return (
            <g
              key={item.label}
              onMouseEnter={() => setHover(index)}
              className="cursor-default"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(barH, item.value > 0 ? 2 : 0)}
                rx="8"
                fill={active ? '#3565DF' : COLORS[index % COLORS.length]}
              />
              <text
                x={x + barW / 2}
                y={height - 18}
                textAnchor="middle"
                fill="#64748B"
                fontSize="11"
              >
                {shortLabel(item.label)}
              </text>
            </g>
          )
        })}
      </svg>
      {hover !== null ? (
        <div className="pointer-events-none absolute top-2 right-2 rounded-[10px] border border-line bg-white px-3 py-1.5 text-xs shadow-[0_4px_12px_rgb(15_23_42/0.08)]">
          <p className="font-medium text-ink">{items[hover].label}</p>
          <p className="text-muted">
            {formatNumber(items[hover].value)}
            {valueLabel ? ` ${valueLabel}` : ''}
          </p>
        </div>
      ) : null}
    </div>
  )
}

function formatChartDay(value: string | number | undefined) {
  const raw = String(value ?? '')
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return `${match[3]}/${match[2]}/${match[1]}`
  return raw
}

function shortLabel(label: string) {
  return label.length > 12 ? `${label.slice(0, 11)}…` : label
}
