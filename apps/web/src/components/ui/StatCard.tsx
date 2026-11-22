import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'
import type { ReactNode } from 'react'

const CARD = {
  amber: 'bg-linear-to-br from-[#A970DE] to-[#D47AD8]',
  indigo: 'bg-linear-to-br from-[#12A6C8] to-[#28C4ED]',
  green: 'bg-linear-to-br from-[#12BFA6] to-[#3DBA6A]',
  orange: 'bg-linear-to-br from-[#F07865] to-[#FF9A4A]',
} as const

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'indigo',
  size = 'md',
  format = formatNumber,
}: {
  label: string
  value: number
  hint?: string
  icon: ReactNode
  tone?: keyof typeof CARD
  size?: 'md' | 'lg'
  format?: (value: number) => string
}) {
  const large = size === 'lg'

  return (
    <div
      className={cn(
        'rounded-[16px] p-5 shadow-[0_1px_2px_rgb(15_23_42/0.06)] lg:p-6',
        CARD[tone],
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-5 font-semibold text-white/90">{label}</p>
          <p
            className={cn(
              'mt-3 leading-none font-bold tracking-tight break-words text-white',
              large ? 'text-[42px]' : 'text-[40px]',
            )}
          >
            {format(value)}
          </p>
          <p className={cn('mt-3 text-xs leading-4 text-white/80', !hint && 'invisible')}>{hint || '\u00a0'}</p>
        </div>
        <div
          className={cn(
            'flex shrink-0 items-center justify-center rounded-[14px] bg-white/20 text-white',
            large ? 'size-14' : 'size-12',
          )}
        >
          {icon}
        </div>
      </div>
    </div>
  )
}
