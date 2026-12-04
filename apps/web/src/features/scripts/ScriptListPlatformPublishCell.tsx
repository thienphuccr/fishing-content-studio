import { cn } from '@/lib/cn'
import { formatDateTimeVn } from '@/lib/format'
import { isValidHttpUrl } from '@fcs/shared'
import { ExternalLink } from 'lucide-react'
import type { ScriptPlatformPublishSummary } from '@/types/api'

const TONE: Record<'success' | 'info' | 'neutral', string> = {
  success: 'text-emerald-700',
  info: 'text-indigo-700',
  neutral: 'text-slate-500',
}

function toneFromLabel(label: string): keyof typeof TONE {
  if (label === 'Đã đăng') return 'success'
  if (label === 'Đã lên lịch') return 'info'
  return 'neutral'
}

export function ScriptListPlatformPublishCell({
  row,
}: {
  row: ScriptPlatformPublishSummary | undefined
}) {
  const label = row?.statusLabel ?? 'Chưa đăng'
  const tone = toneFromLabel(label)
  const iso =
    label === 'Đã đăng' ? row?.publishedAt : label === 'Đã lên lịch' ? row?.scheduledAt : null
  const when = formatDateTimeVn(iso)
  const link = isValidHttpUrl(row?.postUrl) ? row!.postUrl! : null

  return (
    <div className="min-w-[7.5rem] space-y-0.5 text-center leading-tight">
      <p className={cn('text-xs font-semibold whitespace-nowrap', TONE[tone])}>{label}</p>
      {when && iso ? (
        <time className="block whitespace-nowrap text-[11px] tabular-nums text-slate-500" dateTime={iso}>
          {when}
        </time>
      ) : null}
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-indigo-700 hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          Link
          <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
    </div>
  )
}
