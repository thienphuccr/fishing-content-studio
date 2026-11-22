import { StatusBadge } from '@/components/ui/StatusBadge'
import { formatDateTimeVn } from '@/lib/format'
import { SCRIPT_STATUS_LABEL } from '@/lib/labels'
import type { ScriptPublishInfo, ScriptStatus } from '@/types/api'
import { ExternalLink } from 'lucide-react'
import { SCRIPT_PUBLISH_TIME_TOOLTIP, ScriptTimestampLine } from './script-timestamps'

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

  const when = formatDateTimeVn(publishInfo?.publishedAt)

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <StatusBadge value="PUBLISHED" label={SCRIPT_STATUS_LABEL.PUBLISHED} />
      {when ? (
        variant === 'detail' ? (
          <ScriptTimestampLine label="Xác nhận đã đăng lúc" iso={publishInfo?.publishedAt} title={SCRIPT_PUBLISH_TIME_TOOLTIP} />
        ) : (
          <span className="text-xs text-muted" title={SCRIPT_PUBLISH_TIME_TOOLTIP}>
            Xác nhận đã đăng lúc {when}
          </span>
        )
      ) : (
        <span className="text-xs text-muted">Đã xác nhận (chưa có giờ)</span>
      )}
      {publishInfo?.tiktokUrl ? (
        <a
          href={publishInfo.tiktokUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-indigo-700 hover:text-indigo-800 hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          TikTok
          <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
    </div>
  )
}