import { StatusBadge } from '@/components/ui/StatusBadge'
import { formatDate, formatDateTime } from '@/lib/format'
import { SCRIPT_STATUS_LABEL } from '@/lib/labels'
import type { ScriptPublishInfo, ScriptStatus } from '@/types/api'
import { ExternalLink } from 'lucide-react'

type ScriptPublishSummaryProps = {
  status: ScriptStatus
  publishInfo?: ScriptPublishInfo | null
  /** list table: compact; detail: show date with time */
  variant?: 'compact' | 'detail'
}

export function ScriptPublishSummary({ status, publishInfo, variant = 'compact' }: ScriptPublishSummaryProps) {
  if (status !== 'PUBLISHED') {
    return <span className="text-xs text-muted">Chưa đăng TikTok</span>
  }

  const when = publishInfo?.publishedAt
    ? variant === 'detail'
      ? formatDateTime(publishInfo.publishedAt)
      : formatDate(publishInfo.publishedAt)
    : null

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <StatusBadge value="PUBLISHED" label={SCRIPT_STATUS_LABEL.PUBLISHED} />
      {when ? <span className="text-xs text-muted">Đăng {when}</span> : null}
      {publishInfo?.tiktokUrl ? (
        <a
          href={publishInfo.tiktokUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          TikTok
          <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
    </div>
  )
}