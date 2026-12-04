import { StatusBadge } from '@/components/ui/StatusBadge'
import { formatDateTimeVn } from '@/lib/format'
import { SCRIPT_STATUS_LABEL } from '@/lib/labels'
import type { ScriptPublishInfo, ScriptStatus } from '@/types/api'
import { SCRIPT_PUBLISH_TIME_TOOLTIP, ScriptTimestampLine } from './script-timestamps'
import { TikTokUrlLink } from './TikTokUrlLink'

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
      <TikTokUrlLink url={publishInfo?.tiktokUrl} />
    </div>
  )
}